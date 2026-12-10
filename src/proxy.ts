import { getSessionCookie } from 'better-auth/cookies';
import { type NextRequest, NextResponse } from 'next/server';
import { clientAddress } from './lib/client-address';
import { Forbidden, RateLimited } from './lib/errors';
import { indexNowKey } from './lib/indexnow';
import { matchPattern } from './lib/navigation/match-pattern';
import { PAGE_PATTERNS, PUBLIC_FILES } from './lib/page-routes';
import { isPublic } from './lib/public-routes';
import { contentSecurityPolicy } from './lib/security-headers';
import { RETURN_PATH_HEADER, signInPath } from './lib/sign-in';
import { assertWorkshopAccess } from '@/modules/identity';

// Route protection's first layer: deny by default, an optimistic cookie check that never touches the
// database, except under /workshop and the two counted pages, /compendium and /help/search (claude-docs/auth/route-protection.md, "Route protection").

/**
 * Whether an address is a page or a file the app serves; one that is neither holds nothing to protect, so a signed-out visitor
 * reaches the 404, not Sign In. `/coven/<any slug>` is a page, so no coven's existence shows. Generated from `src/app` and `public/`
 * (claude-docs/design-decisions/mb.124-signed-out-404-route-list.md).
 */
function isKnownAddress(pathname: string): boolean {
  // An empty segment (`//host/x`) is never an ordinary mistyped address, so it keeps the redirect.
  if (pathname.includes('//')) return true;
  return PUBLIC_FILES.includes(pathname) || matchPattern(PAGE_PATTERNS, pathname) !== null;
}

/**
 * The staging component workshop's static files have no page to call `requireSession()`, so the proxy asks
 * the database itself here (claude-docs/workshop.md, "On staging").
 */
const WORKSHOP = '/workshop';

function isWorkshop(pathname: string): boolean {
  return pathname === WORKSHOP || pathname.startsWith(`${WORKSHOP}/`);
}

/**
 * The workshop's Content Security Policy: its scripts may fetch only files under /workshop/ on the browser's
 * address; not `'none'`, which breaks Storybook, and not `'self'`, which cannot take a path
 * (claude-docs/workshop.md, "The workshop's Content Security Policy").
 */
function workshopPolicy(request: NextRequest): string {
  return `connect-src ${browserHost(request)}${WORKSHOP}/`;
}

// A host with an optional port, nothing that could end the CSP source.
const HOST = /^(?:[a-z0-9.-]+|\[[0-9a-f:.]+\])(?::\d+)?$/i;

/**
 * The host in the browser's address bar for the policy above, not `nextUrl.host`, which is where the server
 * was reached (claude-docs/workshop.md, "The workshop's Content Security Policy").
 */
function browserHost(request: NextRequest): string {
  const named =
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ?? request.headers.get('host');
  return named && HOST.test(named) ? named : request.nextUrl.host;
}

async function refuseWorkshop(request: NextRequest, returnPath: string) {
  // Imported here so every other request keeps a proxy that never loads the
  // database client.
  const { sessionFromHeaders } = await import('./lib/request-session');
  const session = await sessionFromHeaders(request.headers);
  if (!session) return NextResponse.redirect(new URL(signInPath(returnPath), request.url));
  try {
    assertWorkshopAccess(session);
    return null;
  } catch (error) {
    if (error instanceof Forbidden) return new NextResponse(error.message, { status: 403 });
    throw error;
  }
}

const ENTRY_PAGE = /^\/compendium\/ingredients\/([^/]+)$/;
const DELETED_SLUGS_PATH = '/api/compendium/deleted-slugs';

/**
 * A deleted entry's address answers 410 Gone, which a page cannot (it answers only 404), so the proxy does. It reads the
 * cached list of deleted slugs through its route, never the database, and an unreadable list lets the request reach the
 * page (claude-docs/seo/ai-discovery.md, "A deleted entry's address").
 */
async function goneEntry(request: NextRequest): Promise<NextResponse | null> {
  const match = ENTRY_PAGE.exec(request.nextUrl.pathname);
  if (!match) return null;
  try {
    const slug = decodeURIComponent(match[1]);
    const answer = await fetch(new URL(DELETED_SLUGS_PATH, request.url), {
      signal: AbortSignal.timeout(2000),
    });
    if (!answer.ok) return null;
    const slugs: unknown = await answer.json();
    if (!Array.isArray(slugs) || !slugs.includes(slug)) return null;
    return new NextResponse(null, { status: 410, headers: { 'X-Robots-Tag': 'noindex' } });
  } catch {
    return null;
  }
}

/**
 * IndexNow checks a ping by fetching `/<key>.txt`, whose body is the key. The address comes from the environment, so no
 * route in `src/app` can be named after it, and a file named after the key is found only by someone who knows the key
 * (claude-docs/seo/ai-discovery.md, "Telling IndexNow a page changed"). Nothing is answered while no key is set.
 */
function indexNowKeyFile(pathname: string): NextResponse | null {
  const key = indexNowKey();
  if (!key || pathname !== `/${key}.txt`) return null;
  return new NextResponse(key, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

// A page cannot answer 429, so the proxy counts these two pages' loads (prefetches included) per client address.
const COUNTED_PAGES: Record<string, 'compendium' | 'help-search'> = {
  '/compendium': 'compendium',
  '/help/search': 'help-search',
};

/** Answers 429 over the page's limit; a count that fails for any other reason lets the page load. */
async function refuseOverLimit(request: NextRequest): Promise<NextResponse | null> {
  const limit = COUNTED_PAGES[request.nextUrl.pathname];
  if (!limit) return null;
  try {
    // Imported here so every other request keeps a proxy that never loads the database client.
    const { assertUnderClientLimit } = await import('@/modules/support');
    await assertUnderClientLimit(limit, clientAddress(request.headers));
    return null;
  } catch (error) {
    if (error instanceof RateLimited) {
      return new NextResponse(error.message, {
        status: 429,
        headers: { 'Retry-After': String(error.retryAfterSeconds) },
      });
    }
    // oxlint-disable-next-line no-console -- the log is how a page count that did not land is seen
    console.error('proxy: the page limit could not be counted; the page loads', error);
    return null;
  }
}

async function route(request: NextRequest): Promise<NextResponse> {
  const keyFile = indexNowKeyFile(request.nextUrl.pathname);
  if (keyFile) return keyFile;

  const overLimit = await refuseOverLimit(request);
  if (overLimit) return overLimit;

  const gone = await goneEntry(request);
  if (gone) return gone;

  const { pathname, search } = request.nextUrl;
  const returnPath = `${pathname}${search}`;

  if (
    !isPublic(pathname) &&
    (isKnownAddress(pathname) || isWorkshop(pathname)) &&
    !getSessionCookie(request)
  ) {
    return NextResponse.redirect(new URL(signInPath(returnPath), request.url));
  }

  const workshop = isWorkshop(pathname);
  if (workshop) {
    const refusal = await refuseWorkshop(request, returnPath);
    if (refusal) return refusal;
  }

  // Set on every request the proxy passes, so a client-supplied value never
  // survives to the page.
  const headers = new Headers(request.headers);
  headers.set(RETURN_PATH_HEADER, returnPath);
  if (!workshop) {
    // Next reads the nonce from the forwarded request's policy and stamps its own scripts with it, so the
    // request carries the policy the browser is sent; a client's own policy header is overwritten here.
    const policy = contentSecurityPolicy(
      process.env.NODE_ENV === 'development',
      Buffer.from(crypto.randomUUID()).toString('base64'),
    );
    headers.set('Content-Security-Policy', policy);
    const page = NextResponse.next({ request: { headers } });
    page.headers.set('Content-Security-Policy', policy);
    return page;
  }

  // Storybook links its files relative to the page, so the manager is served from under /workshop/ by
  // redirect, not rewrite (claude-docs/workshop.md, "On staging").
  const response =
    pathname === WORKSHOP
      ? NextResponse.redirect(new URL(`${WORKSHOP}/index.html${search}`, request.url))
      : NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', workshopPolicy(request));
  return response;
}

/**
 * Query parameters that make an address a copy of a real page, kept out of search results; the pager's
 * `after` and `before` are left out (claude-docs/seo/ai-discovery.md, "Keeping copies out of search").
 */
const NOINDEX_PARAMS = ['entry', 'support'];

/**
 * Anything but a production deploy is noindex, keyed on `VERCEL_ENV`, not `NODE_ENV`; on production only an
 * address carrying one of NOINDEX_PARAMS is marked (claude-docs/seo/ai-discovery.md, "Keeping copies out of
 * search").
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const response = await route(request);
  if (process.env.VERCEL_ENV !== 'production') response.headers.set('X-Robots-Tag', 'noindex');
  else if (NOINDEX_PARAMS.some((name) => request.nextUrl.searchParams.has(name))) {
    response.headers.set('X-Robots-Tag', 'noindex, follow');
  }
  return response;
}

export const config = {
  // Everything except Next's assets, `/api/*` and the Workflow routes is matched, so a file dropped into
  // public/ is a protected page until listed. A named prefix, never an extension pattern; must be a literal
  // (claude-docs/auth/route-protection.md, "The matcher").
  matcher: ['/((?!api/|_next/|\\.well-known/workflow/).*)'],
};
