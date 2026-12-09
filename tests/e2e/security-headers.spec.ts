import type { Page, Response } from '@playwright/test';
import { test, expect } from './fixtures';
import { recreateE2eDatabase } from './database';
import { signInAs } from './session';
import { hydrated } from './waits';

// Against the built server: the headers arrive, and the policy blocks nothing the pages need. Chromium
// logs a refused load to the console and fires `securitypolicyviolation`; both are collected.

test.beforeAll(async () => {
  await recreateE2eDatabase();
});

async function collectViolations(page: Page): Promise<string[]> {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/content security policy/i.test(message.text())) violations.push(message.text());
  });
  await page.exposeFunction('reportViolation', (text: string) => violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const { violatedDirective, blockedURI, sourceFile, lineNumber } = event;
      void (window as unknown as { reportViolation: (text: string) => void }).reportViolation(
        `${violatedDirective} ${blockedURI} ${sourceFile}:${lineNumber}`,
      );
    });
  });
  return violations;
}

/** Every `Content-Security-Policy` header the response carried, each on its own. */
async function policiesOf(response: Response | null): Promise<string[]> {
  if (!response) return [];
  return (await response.headersArray())
    .filter(({ name }) => name.toLowerCase() === 'content-security-policy')
    .map(({ value }) => value);
}

/** The nonce the policy's `script-src` names, or undefined when it names none. */
function nonceOf(policy: string | undefined): string | undefined {
  const scripts = (policy ?? '')
    .split(';')
    .map((part) => part.trim().split(/\s+/))
    .find(([name]) => name === 'script-src');
  return scripts?.find((source) => source.startsWith("'nonce-"))?.slice("'nonce-".length, -1);
}

/**
 * Loads a page and checks what every page owes the nonce policy: one policy header, whose `script-src` carries a nonce
 * and no `'unsafe-inline'`, and the pre-paint scripts ran under it (the `data-js` one marks `<html>` only if it ran).
 * Returns the nonce.
 */
async function loadUnderNonce(page: Page, path: string, status = 200): Promise<string> {
  const response = await page.goto(path, { waitUntil: 'load' });
  expect(response?.status()).toBe(status);
  // A late resource's violation only shows once the page has loaded and hydrated.
  await hydrated(page, 'main');

  const policies = await policiesOf(response);
  expect(policies).toHaveLength(1);
  const nonce = nonceOf(policies[0]);
  expect(nonce).toBeDefined();
  expect(policies[0]).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  await expect(page.locator('html[data-js]')).toHaveCount(1);
  return nonce!;
}

/**
 * Adds an inline script that sets a flag, with or without a nonce, and says whether it ran. The script is
 * created in the page, as an injected one would be.
 */
async function inlineScriptRuns(page: Page, flag: string, nonce?: string): Promise<boolean> {
  return page.evaluate(
    ({ flag, nonce }) => {
      const script = document.createElement('script');
      if (nonce) script.nonce = nonce;
      script.textContent = `window[${JSON.stringify(flag)}] = true;`;
      document.head.append(script);
      return (window as unknown as Record<string, unknown>)[flag] === true;
    },
    { flag, nonce },
  );
}

/** A script without the nonce is refused, with a violation; the same script with the page's nonce runs. */
async function expectOnlyTheNonceRuns(page: Page, nonce: string, violations: string[]) {
  expect(violations).toEqual([]);

  expect(await inlineScriptRuns(page, '__testwortBare')).toBe(false);
  await expect.poll(() => violations.length).toBe(1);
  expect(violations[0]).toMatch(/script-src/);

  expect(await inlineScriptRuns(page, '__testwortNonced', nonce)).toBe(true);
  expect(violations).toHaveLength(1);
}

test('the home page and the compendium load under the nonce with no violation', async ({
  page,
}) => {
  const violations = await collectViolations(page);

  for (const path of ['/', '/compendium']) await loadUnderNonce(page, path);
  await expect(page.getByRole('navigation', { name: 'Site' })).toBeVisible();

  expect(violations).toEqual([]);
});

test('two loads of the same page are sent different nonces', async ({ page }) => {
  const first = await loadUnderNonce(page, '/');
  const second = await loadUnderNonce(page, '/');

  expect(first).not.toBe(second);
});

// Next is served the config `withWorkflow` builds, not the named export the unit test reads, so only a real
// response shows the headers reach a route handler's answer and `X-Powered-By` stays off.
test('a GraphQL response from the built server carries the browser defences and no X-Powered-By', async ({
  request,
}) => {
  const response = await request.post('/api/graphql', {
    data: { query: '{ ok }' },
    headers: { 'x-sorrel-client': 'web' },
  });
  const headers = response.headers();

  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['cross-origin-opener-policy']).toBe('same-origin');
  expect(headers['permissions-policy']).toContain('camera=()');
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['content-security-policy']).toContain("default-src 'none'");
  expect(headers['x-powered-by']).toBeUndefined();
});

test('a signed-in page loads under the nonce with no violation', async ({ page }) => {
  await signInAs(page, 'headers@security-headers.test');
  const violations = await collectViolations(page);

  await loadUnderNonce(page, '/account');
  await expect(page.getByRole('main')).toBeVisible();

  expect(violations).toEqual([]);
});

test('an address no page matches shows its not-found page under the nonce with no violation', async ({
  page,
}) => {
  const violations = await collectViolations(page);

  await loadUnderNonce(page, '/testwort-no-such-page', 404);
  await expect(page.getByRole('main')).toBeVisible();

  expect(violations).toEqual([]);
});

test('on a public page an injected inline script runs only with the nonce', async ({ page }) => {
  const violations = await collectViolations(page);
  const nonce = await loadUnderNonce(page, '/compendium');

  await expectOnlyTheNonceRuns(page, nonce, violations);
});

test('on a signed-in page an injected inline script runs only with the nonce', async ({ page }) => {
  await signInAs(page, 'injected@security-headers.test');
  const violations = await collectViolations(page);
  const nonce = await loadUnderNonce(page, '/account');

  await expectOnlyTheNonceRuns(page, nonce, violations);
});
