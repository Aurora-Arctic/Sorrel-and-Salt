import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, securityHeaders } from '@/lib/security-headers';
import { COMPENDIUM_REVALIDATE_SECONDS } from '@/lib/compendium-revalidate';
import { nextConfig } from '../../next.config';

// Next reads a `source` as path-to-regexp; the rules here are one regex group, which a RegExp
// reads too. Without `rules`, the config's own, which the test run reads as production.
async function headersFor(
  path: string,
  rules: { source: string; headers: { key: string; value: string }[] }[] | undefined = undefined,
): Promise<Record<string, string>> {
  rules ??= (await nextConfig.headers?.()) ?? [];
  const applied: Record<string, string> = {};
  for (const rule of rules) {
    if (!new RegExp(`^${rule.source}$`).test(path)) continue;
    for (const { key, value } of rule.headers) applied[key.toLowerCase()] = value;
  }
  return applied;
}

/** The browser features the Permissions-Policy turns off; each is sent as `name=()`. */
const FEATURES_OFF = ['camera', 'microphone', 'geolocation', 'payment', 'usb'];

/** Features the site uses, which the Permissions-Policy must not name. */
const KEPT_FEATURES = [
  'fullscreen',
  'clipboard-write',
  'publickey-credentials-get',
  'publickey-credentials-create',
];

const API_REFERRER_POLICY = 'no-referrer';

/** The directives a real API route's response carries in production. */
const API_POLICY_DIRECTIVES = ["default-src 'none'", "frame-ancestors 'none'"];

/** A path under each route folder in src/app/api/. */
const API_ROUTE_PATHS = [
  '/api/graphql',
  '/api/auth/get-session',
  '/api/cron/document-mailing',
  '/api/compendium/deleted-slugs',
];

/** An address under /api/ that no route handles, answered with the site's not-found page. */
const UNHANDLED_API_PATH = '/api/testwort-not-a-route';

function directivesOf(policy: string | undefined): Set<string> {
  return new Set((policy ?? '').split(';').map((directive) => directive.trim()));
}

/** The sources one directive of a policy names, or none when the policy lacks it. */
function sourcesOf(policy: string, directive: string): string[] {
  const found = policy
    .split(';')
    .map((part) => part.trim().split(/\s+/))
    .find(([name]) => name === directive);
  return found ? found.slice(1) : [];
}

/** An invented nonce; the proxy makes a random one per request. */
const NONCE = 'VGVzdHdvcnROb25jZQ==';

/** Pages, public and signed-in, and an address no page matches, which the site's not-found page answers. */
const PAGE_PATHS = [
  '/',
  '/compendium',
  '/coven/some-coven',
  '/keepers/people',
  '/support/request',
  '/testwort-no-such-page',
];

/** How many of the rules that match a path set a Content-Security-Policy. */
function policyRulesFor(
  path: string,
  rules: { source: string; headers: { key: string; value: string }[] }[],
): number {
  return rules.filter(
    (rule) =>
      new RegExp(`^${rule.source}$`).test(path) &&
      rule.headers.some(({ key }) => key.toLowerCase() === 'content-security-policy'),
  ).length;
}

/** The feature names a Permissions-Policy value sets, mapped to their allow lists. */
function permissionsNamed(policy: string | undefined): Map<string, string> {
  const named = new Map<string, string>();
  for (const directive of (policy ?? '').split(',')) {
    const [name, allow] = directive.trim().split('=');
    if (name) named.set(name.trim(), (allow ?? '').trim());
  }
  return named;
}

/** Headers every path but the workshop carries, `/api/*` included, with the check each value must pass. */
const BROWSER_DEFENCES: { header: string; check: (value: string | undefined) => void }[] = [
  { header: 'x-frame-options', check: (value) => expect(value).toBe('DENY') },
  { header: 'cross-origin-opener-policy', check: (value) => expect(value).toBe('same-origin') },
  {
    header: 'permissions-policy',
    check: (value) => {
      expect(value).toBeDefined();
      const named = permissionsNamed(value);
      for (const feature of FEATURES_OFF) expect(named.get(feature)).toBe('()');
    },
  },
];

describe('security headers', () => {
  it.each(['/', '/compendium', '/coven/some-coven', '/keepers/people'])(
    '%s carries the page headers',
    async (path) => {
      const headers = await headersFor(path);
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    },
  );

  it('names its sources and allows neither a blanket source nor eval in production', () => {
    const policy = contentSecurityPolicy(false, NONCE);
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("base-uri 'self'");
    expect(policy).not.toMatch(/(^|[\s;])\*(\s|;|$)/);
    expect(policy).not.toContain('unsafe-eval');
  });

  it('allows eval only in development', () => {
    expect(contentSecurityPolicy(true, NONCE)).toContain('unsafe-eval');
  });

  // An injected inline script runs only if it carries the nonce the page was sent.
  it.each([false, true])(
    'lets scripts run by the nonce it is given, not as any inline script (development: %s)',
    (development) => {
      const scripts = sourcesOf(contentSecurityPolicy(development, NONCE), 'script-src');
      expect(scripts).toContain(`'nonce-${NONCE}'`);
      expect(scripts).not.toContain("'unsafe-inline'");
    },
  );

  it('names a different nonce for a different request', () => {
    const other = 'T3RoZXJUZXN0d29ydA==';
    expect(sourcesOf(contentSecurityPolicy(false, other), 'script-src')).toContain(
      `'nonce-${other}'`,
    );
    expect(sourcesOf(contentSecurityPolicy(false, other), 'script-src')).not.toContain(
      `'nonce-${NONCE}'`,
    );
  });

  // React debugging tools in development need eval, beside the nonce.
  it('keeps eval in development under the nonce policy', () => {
    const scripts = sourcesOf(contentSecurityPolicy(true, NONCE), 'script-src');
    expect(scripts).toContain(`'nonce-${NONCE}'`);
    expect(scripts).toContain("'unsafe-eval'");
    expect(sourcesOf(contentSecurityPolicy(false, NONCE), 'script-src')).not.toContain(
      "'unsafe-eval'",
    );
  });

  // React `style` attributes cannot carry a nonce.
  it('keeps inline styles allowed', () => {
    expect(sourcesOf(contentSecurityPolicy(false, NONCE), 'style-src')).toContain(
      "'unsafe-inline'",
    );
  });

  // The proxy sends a page its policy with a fresh nonce; a static rule here would be a second header, without it.
  it.each([false, true])(
    'gives no page a static policy from the config (development: %s)',
    (development) => {
      const rules = securityHeaders(development);
      // Precondition: the counter finds a policy rule where one is set.
      if (!development) expect(policyRulesFor('/api/graphql', rules)).toBe(1);
      for (const path of PAGE_PATHS) expect(policyRulesFor(path, rules)).toBe(0);
    },
  );

  it.each(API_ROUTE_PATHS)('sends %s exactly one policy, the strict one', async (path) => {
    const rules = (await nextConfig.headers?.()) ?? [];
    expect(policyRulesFor(path, rules)).toBe(1);
    expect((await headersFor(path))['content-security-policy']).toBe(
      API_POLICY_DIRECTIVES.join('; '),
    );
  });

  it('leaves HSTS to Vercel, which already sends it on the production domain', async () => {
    expect((await headersFor('/'))['strict-transport-security']).toBeUndefined();
  });

  it('sends the workshop none of them, as it keeps its own', async () => {
    for (const path of ['/workshop', '/workshop/index.html', '/workshop/assets/a.js']) {
      expect(await headersFor(path)).toEqual({});
    }
  });

  it('sends an API response the strict policy, not the page one, as it is not a document', async () => {
    const headers = await headersFor('/api/graphql');
    const directives = directivesOf(headers['content-security-policy']);
    expect(directives.has("default-src 'none'")).toBe(true);
    expect(headers['content-security-policy']).not.toContain('script-src');
    expect(headers['x-content-type-options']).toBe('nosniff');
  });

  it.each(API_ROUTE_PATHS)('sends %s the strict policy in production', async (path) => {
    const directives = directivesOf((await headersFor(path))['content-security-policy']);
    for (const directive of API_POLICY_DIRECTIVES) expect(directives.has(directive)).toBe(true);
  });

  // In development the in-browser query tool loads its files from another site.
  it.each(API_ROUTE_PATHS)('sends %s no policy in development', async (path) => {
    expect(
      (await headersFor(path, securityHeaders(false)))['content-security-policy'],
    ).toBeDefined();
    expect(
      (await headersFor(path, securityHeaders(true)))['content-security-policy'],
    ).toBeUndefined();
  });

  // The site's not-found page answers it, and keeps its styles and scripts.
  it('sends an address under /api/ that no route handles no policy', async () => {
    expect((await headersFor('/api/graphql'))['content-security-policy']).toBeDefined();
    expect((await headersFor(UNHANDLED_API_PATH))['content-security-policy']).toBeUndefined();
  });

  it.each(
    BROWSER_DEFENCES.flatMap(({ header, check }) =>
      ['/', '/compendium', '/api/graphql'].map((path) => ({ header, check, path })),
    ),
  )('sends $header on $path', async ({ header, check, path }) => {
    check((await headersFor(path))[header]);
  });

  it.each(BROWSER_DEFENCES)(
    'sends the workshop no $header, which every other path carries',
    async ({ header }) => {
      expect((await headersFor('/'))[header]).toBeDefined();
      expect((await headersFor('/workshop/index.html'))[header]).toBeUndefined();
    },
  );

  // SpellPreview goes fullscreen, the copy buttons write to the clipboard, and passkey sign-in uses the credentials API.
  it('leaves fullscreen, the clipboard and passkeys to their defaults', async () => {
    const policy = (await headersFor('/'))['permissions-policy'];
    expect(policy).toBeDefined();
    const named = permissionsNamed(policy);
    for (const feature of KEPT_FEATURES) expect(named.has(feature)).toBe(false);
  });

  it.each(['/api/graphql', '/api/auth/get-session'])('sends %s no referrer', async (path) => {
    expect((await headersFor(path))['referrer-policy']).toBe(API_REFERRER_POLICY);
  });

  it('turns off the X-Powered-By header', () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  // The page reads its request from the fragment in the browser; nothing of it is kept by a cache or sent as a referrer.
  it('sends the mailed-link page no-store and no referrer, and leaves the support page cacheable', async () => {
    const view = await headersFor('/support/request');
    expect(view['cache-control']).toContain('no-store');
    expect(view['referrer-policy']).toBe('no-referrer');

    expect((await headersFor('/support'))['cache-control']).toBeUndefined();
  });
});

describe('CDN cache headers', () => {
  it.each(['/robots.txt', '/sitemap.xml'])(
    "%s is kept by the CDN for the compendium cache's hour",
    async (path) => {
      expect((await headersFor(path))['vercel-cdn-cache-control']).toBe(
        `max-age=${COMPENDIUM_REVALIDATE_SECONDS}`,
      );
    },
  );

  it.each(['/', '/compendium', '/sign-in', '/sitemap.xml.bak', '/api/graphql'])(
    '%s carries no CDN cache header',
    async (path) => {
      expect((await headersFor(path))['vercel-cdn-cache-control']).toBeUndefined();
    },
  );
});
