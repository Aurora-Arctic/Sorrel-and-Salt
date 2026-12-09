import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy } from '@/lib/security-headers';
import { COMPENDIUM_REVALIDATE_SECONDS } from '@/lib/compendium-revalidate';
import { nextConfig } from '../../next.config';

// Next reads a `source` as path-to-regexp; the rules here are one regex group, which a RegExp
// reads too.
async function headersFor(path: string): Promise<Record<string, string>> {
  const rules = (await nextConfig.headers?.()) ?? [];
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
      expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    },
  );

  it('names its sources and allows neither a blanket source nor eval in production', () => {
    const policy = contentSecurityPolicy(false);
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("base-uri 'self'");
    expect(policy).not.toMatch(/(^|[\s;])\*(\s|;|$)/);
    expect(policy).not.toContain('unsafe-eval');
  });

  it('allows eval only in development', () => {
    expect(contentSecurityPolicy(true)).toContain('unsafe-eval');
  });

  it('leaves HSTS to Vercel, which already sends it on the production domain', async () => {
    expect((await headersFor('/'))['strict-transport-security']).toBeUndefined();
  });

  it('sends the workshop none of them, as it keeps its own', async () => {
    for (const path of ['/workshop', '/workshop/index.html', '/workshop/assets/a.js']) {
      expect(await headersFor(path)).toEqual({});
    }
  });

  it('keeps the policy off API responses, which are not documents', async () => {
    const headers = await headersFor('/api/graphql');
    expect(headers['content-security-policy']).toBeUndefined();
    expect(headers['x-content-type-options']).toBe('nosniff');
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
    expect(view['content-security-policy']).toContain("frame-ancestors 'none'");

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
