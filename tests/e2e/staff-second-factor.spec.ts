import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { assertNoAccessibilityViolations } from './axe';
import { recreateE2eDatabase, withE2eSql } from './database';
import { signInAs } from './session';

// Where a held-back staff browser lands, and what it can do there (claude-docs/auth/two-factor.md, "Staff need a second step").

test.beforeAll(async () => {
  await recreateE2eDatabase();
});

const GATE = '/account/second-factor-required';

const setTwoFactor = (userId: string, on: boolean) =>
  withE2eSql((sql) => sql`update users set two_factor_enabled = ${on} where id = ${userId}`);

/** Sets the two-factor flag outright, whatever the sign-in helper's default. */
async function signInStaff(
  page: Page,
  role: 'admin' | 'curator',
  { twoFactor, providers }: { twoFactor: boolean; providers: readonly string[] },
): Promise<string> {
  const { userId } = await signInAs(
    page,
    `${role}-${crypto.randomUUID().slice(0, 8)}@second-factor.test`,
    providers,
    role,
  );
  await setTwoFactor(userId, twoFactor);
  return userId;
}

async function mainLinkTargets(page: Page): Promise<string[]> {
  const hrefs = await page
    .getByRole('main')
    .getByRole('link')
    .evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href));
  return hrefs.map((href) => {
    const url = new URL(href);
    return `${url.pathname}${url.hash}`;
  });
}

test.describe('a staff account without a second factor', () => {
  test('a keeper opening /keepers lands on the second-factor page, staff links still shown', async ({
    page,
  }) => {
    await signInStaff(page, 'admin', { twoFactor: false, providers: ['credential'] });

    await page.goto('/keepers');

    await expect(page).toHaveURL((url) => url.pathname === GATE);
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
    await assertNoAccessibilityViolations(page);
    const site = page.getByRole('navigation', { name: 'Site' });
    await expect(site.getByRole('link', { name: 'Keepers' })).toBeVisible();
    await expect(site.getByRole('link', { name: 'Curator' })).toBeVisible();

    const targets = await mainLinkTargets(page);
    expect(targets).toEqual(
      expect.arrayContaining(['/account/sign-in#two-factor', '/account/sign-in#passkeys', '/']),
    );
  });

  test('each set-up link opens its part of the sign-in settings', async ({ page }) => {
    await signInStaff(page, 'admin', { twoFactor: false, providers: ['credential'] });

    for (const fragment of ['#two-factor', '#passkeys']) {
      await page.goto(GATE);
      // By where it points, since tests check no wording.
      await page
        .getByRole('main')
        .getByRole('link')
        .and(page.locator(`[href="/account/sign-in${fragment}"]`))
        .click();

      await expect(page).toHaveURL(
        (url) => url.pathname === '/account/sign-in' && url.hash === fragment,
      );
    }
  });

  test('a curator opening /curator lands on the second-factor page', async ({ page }) => {
    await signInStaff(page, 'curator', { twoFactor: false, providers: ['credential'] });

    await page.goto('/curator');

    await expect(page).toHaveURL((url) => url.pathname === GATE);
  });

  test('a curator opening /help/staff reads Staff Help and stays there', async ({ page }) => {
    await signInStaff(page, 'curator', { twoFactor: false, providers: ['credential'] });

    await page.goto('/help/staff');

    await expect(page).toHaveURL((url) => url.pathname === '/help/staff');
    await expect(page.getByRole('heading', { level: 1, name: 'Staff Help' })).toBeVisible();
  });

  test('a keeper with no password is offered a passkey and a password, not two-factor', async ({
    page,
  }) => {
    await signInStaff(page, 'admin', { twoFactor: false, providers: ['discord'] });

    await page.goto(GATE);

    await expect(page).toHaveURL((url) => url.pathname === GATE);
    const targets = await mainLinkTargets(page);
    expect(targets).toEqual(
      expect.arrayContaining(['/account/sign-in#passkeys', '/account/sign-in']),
    );
    expect(targets).not.toContain('/account/sign-in#two-factor');
  });
});

test.describe('an account the page is not for', () => {
  test('a keeper with two-factor on reaches /keepers, and is sent home from the page', async ({
    page,
  }) => {
    await signInStaff(page, 'admin', { twoFactor: true, providers: ['credential'] });

    await page.goto('/keepers');
    await expect(page).toHaveURL((url) => url.pathname === '/keepers');

    await page.goto(GATE);
    await expect(page).toHaveURL((url) => url.pathname === '/');
  });

  test('an account with no staff role is sent home from the page', async ({ page }) => {
    await signInAs(page, `member-${crypto.randomUUID().slice(0, 8)}@second-factor.test`);

    await page.goto(GATE);

    await expect(page).toHaveURL((url) => url.pathname === '/');
  });
});
