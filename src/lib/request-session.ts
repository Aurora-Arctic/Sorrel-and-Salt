import { getSessionCookie } from 'better-auth/cookies';
import type { Route } from 'next';
import { headers } from 'next/headers';
import { forbidden, notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { type CovenMembership, membershipBySlug } from '@/modules/coven';
import { currentAgreementVersion } from '@/modules/documents';
import {
  assertCurator,
  assertSiteAdmin,
  assertStaffHelpReader,
  standingAccessPause,
} from '@/modules/identity';
import { agreementIsCurrent } from './agreement-version';
import { auth } from './auth';
import { ACCESS_PAUSED_PATH, covenPausedPath, isPausedViewPage } from './access-paused';
import { AccessPaused, CovenMoved, Forbidden, SecondFactorRequired } from './errors';
import type { Session, SessionState } from './session';
import { movedCovenPath } from './coven-path';
import { isTermsPage, termsPagePath } from './account-terms';
import { emailPagePath, isEmailPage } from './account-email';
import { RETURN_PATH_HEADER, safeReturnPath, signInPath } from './sign-in';
import { isRosterProvider } from './social-providers';
import { sessionOfAccount } from './session-builder';
import { SECOND_FACTOR_REQUIRED_PATH } from './second-factor';
import { isFreshSession } from './session-fresh';
import type { AccountPasskey, AgreedVersion, LinkedAccount } from './types';

// Where the request becomes a service-level `Session`; a service never calls it
// (claude-docs/auth/route-protection.md, "Route protection").

/** The window is Better Auth's resolved `freshAge` (pinned in tests/lib/auth.test.ts); 0 turns the check off, as there. */
async function isFresh(createdAt: Date | string): Promise<boolean> {
  return isFreshSession(createdAt, (await auth.$context).sessionConfig.freshAge);
}

/** Asked of every session, an impersonation's included, since a paused account still signs in. */
async function accessPauseOf(userId: string): Promise<SessionState['accessPause']> {
  const pause = await standingAccessPause(userId);
  return pause && { until: pause.until };
}

function agreedVersionOf(user: object): AgreedVersion {
  const part = (field: string) => Reflect.get(user, field) as number | null | undefined;
  return {
    terms: part('agreedTermsVersion') ?? null,
    disclaimer: part('agreedDisclaimerVersion') ?? null,
    ethics: part('agreedEthicsVersion') ?? null,
  };
}

/** For the GraphQL context, which has no `headers()`; a page reads it through the guards below. */
export async function sessionStateFromHeaders(requestHeaders: Headers): Promise<SessionState> {
  const result = await auth.api.getSession({ headers: requestHeaders });
  if (!result)
    return { session: null, emailVerified: false, termsAgreed: false, sessionFresh: false };
  // Present only while the `admin` plugin is registered and this session is
  // an impersonation; the type holds the plugin in either way.
  const { impersonatedBy } = result.session as { impersonatedBy?: string | null };
  const accessPause = await accessPauseOf(result.user.id);
  const agreedVersion = agreedVersionOf(result.user);
  return {
    session: await sessionOfAccount(result.user, impersonatedBy),
    emailVerified: result.user.emailVerified === true,
    termsAgreed: agreementIsCurrent(agreedVersion, await currentAgreementVersion()),
    agreedVersion,
    sessionFresh: await isFresh(result.session.createdAt),
    ...(accessPause && { accessPause }),
  };
}

/** The session a public page or the proxy acts as: none while a pause stands, so a paused session reads as signed out. */
function actingSession({ session, accessPause }: SessionState): Session | null {
  return accessPause ? null : session;
}

/** Asks the database through Better Auth, so an expired, revoked or forged cookie is `null` though the proxy's cookie check passed it. */
export async function sessionFromHeaders(requestHeaders: Headers): Promise<Session | null> {
  return actingSession(await sessionStateFromHeaders(requestHeaders));
}

// Cached per request: a layout and a page asking both cost one query.
const getSessionState = cache(async (): Promise<SessionState> =>
  sessionStateFromHeaders(await headers()),
);

/** Whether the request carries a session cookie, the check `src/proxy.ts` makes: a page that asks first runs no lookup for a request with none, a crawler's. */
export async function hasSessionCookie(): Promise<boolean> {
  return getSessionCookie(new Headers(await headers())) !== null;
}

/** The signed-in user, or `null`, as a paused session is too on every page but support's. */
export async function getSession(): Promise<Session | null> {
  const state = await getSessionState();
  if (state.accessPause && isPausedViewPage((await forwardedReturnPath()) ?? '')) {
    return state.session;
  }
  return actingSession(state);
}

/**
 * The signed-in user with the pause standing on them, or `null` signed out: for the shell, which a paused account is drawn
 * on every page it reaches, with the notice that it is paused, while the page itself reads it as `getSession()` does.
 */
export async function getShellSession(): Promise<{
  session: Session;
  accessPause?: { until: Date | null };
} | null> {
  const { session, accessPause } = await getSessionState();
  if (!session) return null;
  return accessPause ? { session, accessPause } : { session };
}

/** For the front page, which offers an unverified account the email page rather than a page that would send it there. */
export async function sessionIsVerified(): Promise<boolean> {
  return (await getSessionState()).emailVerified;
}

export async function sessionIsFresh(): Promise<boolean> {
  return (await getSessionState()).sessionFresh;
}

export async function sessionAgreedVersion(): Promise<AgreedVersion | undefined> {
  return (await getSessionState()).agreedVersion;
}

/** The page's own path, which the proxy forwarded, since a page cannot read its URL. */
async function forwardedReturnPath(): Promise<string | undefined> {
  return (await headers()).get(RETURN_PATH_HEADER) ?? undefined;
}

/**
 * The signed-in user or a redirect, without `requireSession()`'s email check, for the shell layout only: a
 * layout throwing the email redirect loops the router (claude-docs/auth/route-protection.md, "Where the email
 * redirect is thrown").
 */
export async function requireSignedIn(): Promise<Session> {
  return signedInFrom(await getSessionState());
}

// The sign-in and pause checks on a state already read, so `requireSession` reads the state once.
async function signedInFrom({ session, accessPause }: SessionState): Promise<Session> {
  const returnPath = await forwardedReturnPath();
  if (accessPause && !isPausedViewPage(returnPath ?? '')) {
    redirect(ACCESS_PAUSED_PATH);
  }
  if (!session) redirect(signInPath(returnPath));
  return session;
}

/** Every protected page calls it before reading anything (claude-docs/auth/admin-bootstrap.md, "The email page"). */
export async function requireSession(): Promise<Session> {
  const state = await getSessionState();
  const session = await signedInFrom(state);
  const { emailVerified, termsAgreed, accessPause } = state;
  const returnPath = await forwardedReturnPath();
  if (!emailVerified && !isEmailPage(returnPath)) {
    redirect(emailPagePath(safeReturnPath(returnPath)));
  }
  // After the address check, so an unverified account proves its address first and agrees second; the acceptance page is exempt
  // from this check as the email page is from the one above. A paused account, which reaches only the support pages here, is
  // not sent: it cannot agree while paused, as the API refuses the agreement, so the acceptance page would send it back.
  if (!termsAgreed && !accessPause && !isTermsPage(returnPath) && !isEmailPage(returnPath)) {
    redirect(termsPagePath(safeReturnPath(returnPath)));
  }
  return session;
}

// A signed-in user the assertion refuses gets Next's forbidden page; `forbidden()` is called from this module.
async function requireRole(assert: (session: Session) => void): Promise<Session> {
  const session = await requireSession();
  try {
    assert(session);
  } catch (error) {
    // First, since SecondFactorRequired is a Forbidden too.
    if (error instanceof SecondFactorRequired) redirect(SECOND_FACTOR_REQUIRED_PATH);
    if (error instanceof Forbidden) forbidden();
    throw error;
  }
  return session;
}

/**
 * A signed-in non-keeper gets Next's forbidden page (403), not a redirect or 404, as `/keepers` is a known path
 * (claude-docs/auth/admin-guard.md, "The admin guard"). The layout and every page call it, since a layout does not re-run on client-side navigation.
 */
export const requireAdminSession = (): Promise<Session> => requireRole(assertSiteAdmin);

/** The people pages call `requireAdminSession()`, which a curator fails (claude-docs/auth/admin-guard.md, "The curator guard"). */
export const requireCuratorSession = (): Promise<Session> => requireRole(assertCurator);

/** Staff help reads as the role an account held back for a second step holds; its writes and the other staff pages still refuse it. */
export const requireStaffHelpSession = (): Promise<Session> => requireRole(assertStaffHelpReader);

// One lookup per slug per request, however many layouts and pages ask.
const covenOf = cache(async (slug: string) => membershipBySlug(await requireSession(), slug));

/** A refusal is a 404, not a 403 (claude-docs/auth/coven-guard.md, "The coven guard"); a member whose access is paused goes to the coven's paused page. */
export async function requireCovenMembership(slug: string): Promise<CovenMembership> {
  try {
    return await covenOf(slug);
  } catch (error) {
    // First, since AccessPaused is a Forbidden too.
    if (error instanceof AccessPaused) redirect(covenPausedPath(slug));
    if (error instanceof CovenMoved)
      redirect(movedCovenPath((await forwardedReturnPath()) ?? '', error.slug) as Route);
    if (error instanceof Forbidden) notFound();
    throw error;
  }
}

const userAccounts = cache(async () => auth.api.listUserAccounts({ headers: await headers() }));

/** Asked of Better Auth, whose table they are; it refuses a request with no session. */
export const linkedAccounts = cache(async (): Promise<LinkedAccount[]> => {
  const accounts = await userAccounts();
  return accounts.flatMap(({ id, providerId }) =>
    isRosterProvider(providerId) ? [{ id, providerId }] : [],
  );
});

export const hasPassword = cache(async (): Promise<boolean> => {
  const accounts = await userAccounts();
  return accounts.some(({ providerId }) => providerId === 'credential');
});

/** Asked of the passkey plugin, whose table they are. */
export const accountPasskeys = cache(async (): Promise<AccountPasskey[]> => {
  const passkeys = await auth.api.listPasskeys({ headers: await headers() });
  return passkeys.map(({ id, name, createdAt }) => ({
    id,
    name: name ?? null,
    createdAt: new Date(createdAt).toISOString(),
  }));
});
