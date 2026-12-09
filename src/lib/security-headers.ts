import type { HeaderRules } from './security-headers-types';
// The headers every page and API response outside the workshop carries (claude-docs/security-headers.md).
// A static policy, not a per-request nonce: a nonce needs every page rendered per request, which would
// end the cached public compendium.

/** Every path but the workshop, which sets its own policy in src/proxy.ts. */
const EVERYTHING = '/((?!workshop(?:/|$)).*)';

/** Documents only: a policy on a JSON response protects nothing, and Altair (dev only) loads its assets from a CDN. */
const DOCUMENTS = '/((?!workshop(?:/|$)|api/).*)';

/** The page a signed-out request's mailed link opens: the browser reads its token from the fragment, so nothing of it is cached or sent as a referrer. */
const VIEW_LINK = '/support/request';

/** Documents but the view link, which has its own referrer policy. */
const REFERRING_DOCUMENTS = '/((?!workshop(?:/|$)|api/|support/request(?:/|$)).*)';

/** The folders under src/app/api/ whose responses carry the strict API policy in production; tests/guards/api-route-folders.test.ts keeps the list whole. */
export const API_ROUTE_FOLDERS: readonly string[] = ['auth', 'compendium', 'cron', 'graphql'];

/** An API response only in a real route folder, so an address no route handles keeps the not-found page's styles. */
const API_ROUTES = `/api/((?:${API_ROUTE_FOLDERS.join('|')})(?:/.*)?)`;

/** Every API response, handled or not. */
const API = '/api/(.*)';

/** A response is data, so it may load and embed nothing. */
const API_POLICY = "default-src 'none'; frame-ancestors 'none'";

/** Each feature off is `name=()`; fullscreen, the clipboard and passkeys stay on their defaults, as the site uses them. */
const PERMISSIONS_POLICY = ['camera', 'microphone', 'geolocation', 'payment', 'usb']
  .map((feature) => `${feature}=()`)
  .join(', ');

export function contentSecurityPolicy(development: boolean, _nonce?: string): string {
  return [
    "default-src 'self'",
    // 'unsafe-inline': Next streams its hydration data in inline scripts, and the root layout's pre-paint
    // theme scripts are inline. Both are the app's own markup, so their hashes change per page.
    // 'unsafe-eval' only in development, where React's debugging tools need it.
    `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ''}`,
    // 'unsafe-inline': React `style` attributes and Next's inline <style> blocks.
    "style-src 'self' 'unsafe-inline'",
    // Backdrop images are inlined as data: URIs by the build when small.
    "img-src 'self' data: blob:",
    // next/font self-hosts both fonts.
    "font-src 'self'",
    // The development server's hot reload socket.
    `connect-src 'self'${development ? ' ws: wss:' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

// No HSTS: Vercel already sends `Strict-Transport-Security` on the production domain, and the header is
// ignored over http.
export function securityHeaders(development: boolean): HeaderRules {
  return [
    {
      source: DOCUMENTS,
      headers: [{ key: 'Content-Security-Policy', value: contentSecurityPolicy(development) }],
    },
    {
      source: REFERRING_DOCUMENTS,
      headers: [{ key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }],
    },
    {
      source: VIEW_LINK,
      headers: [
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'Cache-Control', value: 'no-store' },
      ],
    },
    {
      source: API,
      headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
    },
    // The development query tool at /api/graphql loads its files from another site, so it gets no policy.
    ...(development
      ? []
      : [
          {
            source: API_ROUTES,
            headers: [{ key: 'Content-Security-Policy', value: API_POLICY }],
          },
        ]),
    {
      source: EVERYTHING,
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        { key: 'Permissions-Policy', value: PERMISSIONS_POLICY },
      ],
    },
  ];
}
