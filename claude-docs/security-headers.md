# Security headers

What the browser is told about every page. The page policy is set per request in `src/proxy.ts`; the other headers are set in `next.config.ts` through `src/lib/security-headers.ts`, which also builds the policy.

## What is sent

| Header                       | Value                                                          | On                                                                     |
| ---------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `Content-Security-Policy`    | The page policy below                                          | Every page; not `/api/*`, not the workshop                             |
| `Content-Security-Policy`    | `default-src 'none'; frame-ancestors 'none'`                   | Responses of the route folders in `API_ROUTE_FOLDERS`; production only |
| `Referrer-Policy`            | `strict-origin-when-cross-origin`                              | Every page but the mailed-link page; not `/api/*`, not the workshop    |
| `Referrer-Policy`            | `no-referrer`                                                  | `/api/*` and `/support/request`                                        |
| `X-Content-Type-Options`     | `nosniff`                                                      | Every path, `/api/*` included, but not the workshop                    |
| `X-Frame-Options`            | `DENY`                                                         | The same paths                                                         |
| `Cross-Origin-Opener-Policy` | `same-origin`                                                  | The same paths                                                         |
| `Permissions-Policy`         | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` | The same paths                                                         |
| `X-Powered-By`               | Not sent (`poweredByHeader: false` in `next.config.ts`)        | Everywhere                                                             |

`Permissions-Policy` names only the features the site never uses. Fullscreen (the spell preview), clipboard writes (the copy buttons) and the two passkey features (sign-in) are left at their defaults, so naming any of them would break a feature.

**The workshop** (`/workshop/*`, staging only) is left out of every header above except `X-Powered-By`: it sets its own policy in `src/proxy.ts`, and a second `Content-Security-Policy` header would make the browser apply both.

**The page policy skips `/api/*`** because it describes scripts and styles, which a JSON response has none of.

**The API policy** is sent in production only, because in development Altair, the in-browser query tool at `/api/graphql`, loads its files from another site. It goes on the folders listed in `API_ROUTE_FOLDERS` (`src/lib/security-headers.ts`) and not on all of `/api/*`: an address under `/api/` that no route handles is answered with the site's not-found page, which needs its styles and scripts. `tests/guards/api-route-folders.test.ts` fails when the list and the folders under `src/app/api/` differ, so a new folder must be added to the list.

**The production GraphQL endpoint** refuses an introspection query, and a failing query answers with its own message and code and nothing else (`claude-docs/graphql/protections.md`).

**HSTS** (`Strict-Transport-Security`, which tells the browser to use HTTPS only) is not set here. Checked on 2026-10-30: the production domain already answers with `strict-transport-security: max-age=63072000`, which Vercel adds. The header is ignored over plain http, so setting it again would add nothing.

## The policy

- `default-src 'self'`: anything not named below comes from the site itself.
- `script-src 'self' 'nonce-…'`: Next streams its page data in inline scripts, and the root layout's four pre-paint scripts (theme, Facebook hash, `data-js`, card density) are inline, so they run before first paint. Each carries the request's nonce (see "The nonce"). `'unsafe-eval'` is added in development only, where React's debugging tools need it.
- `style-src 'self' 'unsafe-inline'`: React `style` attributes and Next's inline style blocks.
- `img-src 'self' data: blob:`: small build images are inlined as `data:` URIs.
- `font-src 'self'`: `next/font` serves both fonts from this site.
- `connect-src 'self'`: the site's own `/api/graphql` and `/api/auth/*`. Development adds `ws: wss:` for hot reload.
- `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`: no plugins, no re-pointed relative links, no forms sent to another site, and no framing by any site.

## The nonce

A nonce is a one-use random value that marks which inline scripts may run. `src/proxy.ts` makes one for each page request, builds the page policy with it, and sets that policy on the forwarded request and on the response. A client's own policy header is overwritten, never trusted. The policy has `'nonce-…'` in `script-src` and no `'unsafe-inline'`, so an injected inline script is refused and one carrying the nonce runs.

Next reads the nonce from the forwarded request's policy and stamps its own inline and loaded scripts with it. The root layout reads the same value through `pageNonce()` (`src/lib/page-nonce.ts`) and passes it to the four pre-paint scripts in `src/app/pre-paint-scripts.tsx`. A new inline script takes `nonce={await pageNonce()}` from a server component; without it the browser blocks the script. JSON-LD blocks (`type="application/ld+json"`) are data, not script, and need none.

Next stamps a nonce only on a page rendered per request, and the root layout reads the request's headers, so every page is rendered per request, public pages included. The compendium, vocabulary, document and help data caches (`unstable_cache`) are unchanged: only the page's own render is no longer built ahead.

`style-src` keeps `'unsafe-inline'`, because a React `style` attribute cannot carry a nonce.

The workshop and `/api/*` do not get this policy: the workshop sets its own in the proxy, and `/api/*` is outside the proxy's matcher. `next.config.ts` sends no page policy, so each page has exactly one `Content-Security-Policy` header.

A page the browser draws itself, such as a not-found page (`claude-docs/auth/admin-guard.md`), never runs the server-HTML scripts. `JsMark` in `src/app/pre-paint-scripts.tsx` sets `data-js` there once the page is running.

Zod, which the browser bundle uses, probes for `eval` with `new Function` and catches the failure; the policy would report that as a violation. `src/app/providers.tsx` sets Zod's `jitless` option in the browser to skip the probe.

## Adding a third-party source

Add the origin to the one directive that needs it in `contentSecurityPolicy` (`src/lib/security-headers.ts`): a script host to `script-src`, an API to `connect-src`, an image host to `img-src`. Name the host; never `*` or a bare scheme. Put a comment beside the new entry saying what loads from it. Then run `tests/e2e/security-headers.spec.ts` against a build: it fails on any console report of a blocked load.

## Tests

`tests/lib/security-headers.test.ts` checks which paths get which headers, and `tests/guards/api-route-folders.test.ts` that the API folder list is whole. `tests/e2e/security-headers.spec.ts` loads the home page, `/compendium`, a signed-in page and an unmatched address in a browser and fails on any policy violation; it also checks that an injected inline script runs only with the nonce. `tests/proxy.test.ts` checks the nonce, the single policy and the client-header overwrite.
