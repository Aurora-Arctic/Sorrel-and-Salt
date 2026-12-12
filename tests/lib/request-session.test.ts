import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RETURN_PATH_HEADER } from '@/lib/sign-in';
import { USER_ID } from '../support/constants';

// Better Auth is mocked: whether a cookie is a real session is its job (tests/e2e/route-protection.spec.ts proves it end to end).

const getSessionMock = vi.fn();
const listUserAccountsMock = vi.fn();
let requestHeaders = new Headers();

vi.mock('@/lib/auth', () => ({
  auth: {
    api: { getSession: getSessionMock, listUserAccounts: listUserAccountsMock },
    $context: Promise.resolve({ sessionConfig: { freshAge: 24 * 60 * 60 } }),
  },
}));
vi.mock('next/headers', () => ({ headers: async () => requestHeaders }));
// Next's own redirect and forbidden throw framework errors the router catches;
// these throw something a test can read the outcome off.
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  forbidden: () => {
    throw new Error('forbidden');
  },
  notFound: () => {
    throw new Error('not-found');
  },
}));
// The coven lookup is proved in tests/modules/coven/services/workspace-by-slug.test.ts.
const membershipBySlugMock = vi.fn();
vi.mock('@/modules/coven', () => ({ membershipBySlug: membershipBySlugMock }));
// The pause lookup is the service's, proved against Postgres in tests/db/impersonation.test.ts; here only what the helpers do with its answer.
const standingAccessPauseMock = vi.fn();
// The passkey lookup is proved against Postgres in tests/db/staff-second-factor.test.ts.
const accountHoldsPasskeyMock = vi.fn();
// The versions in force are the documents module's, proved against Postgres in tests/modules/identity/services/terms.test.ts;
// here only how the gate compares an account's agreement with them.
const IN_FORCE = { terms: 3, disclaimer: 4, ethics: 2 };
const currentAgreementVersionMock = vi.fn(async () => IN_FORCE);
vi.mock('@/modules/documents', () => ({ currentAgreementVersion: currentAgreementVersionMock }));
vi.mock('@/modules/identity', async (actual) => ({
  ...(await actual<typeof import('@/modules/identity')>()),
  standingAccessPause: standingAccessPauseMock,
  accountHoldsPasskey: accountHoldsPasskeyMock,
}));

const {
  getSession,
  getShellSession,
  hasSessionCookie,
  hasPassword,
  linkedAccounts,
  requireAdminSession,
  requireCuratorSession,
  requireStaffHelpSession,
  requireCovenMembership,
  requireSession,
  requireSignedIn,
  sessionFromHeaders,
  sessionAgreedVersion,
  sessionIsFresh,
  sessionIsVerified,
} = await import('@/lib/request-session');
const { auth } = await import('@/lib/auth');
const { AccessPaused, CovenMoved, Forbidden } = await import('@/lib/errors');

function betterAuthSession(
  role: unknown,
  emailVerified = true,
  createdAt = new Date(),
  agreed: typeof IN_FORCE | null = IN_FORCE,
  twoFactorEnabled = true,
) {
  return {
    session: { id: 's', token: 't', userId: USER_ID, expiresAt: new Date(), createdAt },
    user: {
      id: USER_ID,
      email: 'fixture@example.test',
      name: 'Fixture',
      role,
      emailVerified,
      twoFactorEnabled,
      agreedTermsVersion: agreed?.terms ?? null,
      agreedDisclaimerVersion: agreed?.disclaimer ?? null,
      agreedEthicsVersion: agreed?.ethics ?? null,
    },
  };
}

beforeEach(() => {
  getSessionMock.mockReset();
  listUserAccountsMock.mockReset();
  standingAccessPauseMock.mockReset();
  standingAccessPauseMock.mockResolvedValue(undefined);
  accountHoldsPasskeyMock.mockReset();
  accountHoldsPasskeyMock.mockResolvedValue(false);
  requestHeaders = new Headers({ cookie: 'better-auth.session_token=t.s' });
});

describe('hasSessionCookie', () => {
  it("is true for a request carrying Better Auth's session cookie and false for one with none", async () => {
    requestHeaders = new Headers({ cookie: 'better-auth.session_token=abc.def' });
    await expect(hasSessionCookie()).resolves.toBe(true);
    requestHeaders = new Headers({ cookie: 'unrelated=1' });
    await expect(hasSessionCookie()).resolves.toBe(false);
    requestHeaders = new Headers();
    await expect(hasSessionCookie()).resolves.toBe(false);
  });
});

describe('getSession', () => {
  it('hands Better Auth the request headers, cookie included', async () => {
    getSessionMock.mockResolvedValue(null);
    await getSession();
    expect(getSessionMock).toHaveBeenCalledWith({ headers: requestHeaders });
  });

  it('is null when there is no session', async () => {
    getSessionMock.mockResolvedValue(null);
    await expect(getSession()).resolves.toBeNull();
  });

  it('maps a session to the service-level one', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('admin'));
    await expect(getSession()).resolves.toEqual({ userId: USER_ID, role: 'admin' });
  });

  // `role` reaches here as Better Auth's plain string. A value outside the
  // column's enum is a bug somewhere upstream, and quietly reading it as
  // 'user' would hide it; which values are roles is tests/lib/session-role.test.ts's.
  it('refuses a role the column does not hold', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('owner'));
    await expect(getSession()).rejects.toThrow(/role/);
  });
});

describe('sessionFromHeaders', () => {
  it('marks the session of an unverified account, and leaves a verified one unmarked', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user', false));
    await expect(sessionFromHeaders(new Headers())).resolves.toMatchObject({
      emailUnverified: true,
    });

    getSessionMock.mockResolvedValue(betterAuthSession('user', true));
    await expect(sessionFromHeaders(new Headers())).resolves.not.toHaveProperty('emailUnverified');
  });

  it('asks Better Auth with the headers it is given, not the ambient request', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('admin'));
    const given = new Headers({ cookie: 'better-auth.session_token=other.s' });

    await expect(sessionFromHeaders(given)).resolves.toEqual({ userId: USER_ID, role: 'admin' });
    expect(getSessionMock).toHaveBeenCalledWith({ headers: given });
  });
});

// The shell's half of `requireSession()`: a layout that throws the email redirect while the
// browser navigates into it never settles, so this one sends only a signed-out visitor away.
describe('requireSignedIn', () => {
  it('returns an unverified account’s session on a page that is not the email page', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user', false));
    requestHeaders.set(RETURN_PATH_HEADER, '/coven');

    await expect(requireSignedIn()).resolves.toEqual({
      userId: USER_ID,
      role: 'user',
      emailUnverified: true,
    });
    // The same request is one `requireSession()` sends away, so it is the
    // missing email check, not the path, that let it through.
    await expect(requireSession()).rejects.toThrow('redirect:/account/email?next=%2Fcoven');
  });
});

// A paused user signs in to a view of the site with support in it and nothing else (claude-docs/design-decisions/auth.md, "What the site access pause closes, and what it decides along the way",
// "A paused user may sign in to reach support"); a keeper impersonating them is shown the same.
describe('a paused session', () => {
  const UNTIL = new Date('2030-01-01T00:00:00.000Z');
  const PAUSED_PAGE = /^redirect:\/access-paused$/;

  function paused() {
    standingAccessPauseMock.mockResolvedValue({ userId: USER_ID, until: UNTIL });
  }

  it('is sent from a coven or account page to the paused page with the pause’s end, where the unpaused session is let through', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    for (const page of ['/coven/wyrdwood', '/account', '/account/security']) {
      requestHeaders.set(RETURN_PATH_HEADER, page);
      await expect(requireSession()).resolves.toMatchObject({ userId: USER_ID });
    }

    paused();

    for (const page of ['/coven/wyrdwood', '/account', '/account/security']) {
      requestHeaders.set(RETURN_PATH_HEADER, page);
      await expect(requireSignedIn()).rejects.toThrow(PAUSED_PAGE);
      await expect(requireSession()).rejects.toThrow(PAUSED_PAGE);
    }
    expect(standingAccessPauseMock).toHaveBeenCalledWith(USER_ID);
  });

  it('reaches the support pages signed in, a request opened on the list included', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    paused();

    for (const page of [
      '/support',
      '/support?support=bug',
      '/account/support',
      '/account/support?request=r1',
    ]) {
      requestHeaders.set(RETURN_PATH_HEADER, page);
      await expect(requireSession()).resolves.toMatchObject({ userId: USER_ID });
      await expect(getSession()).resolves.toMatchObject({ userId: USER_ID });
    }
  });

  it('reaches the support pages without having agreed to the terms, which it could not agree to while paused', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user', true, new Date(), null));
    requestHeaders.set(RETURN_PATH_HEADER, '/account/support');
    await expect(requireSession()).rejects.toThrow('redirect:/account/terms');

    paused();

    for (const page of ['/support', '/account/support', '/account/support?request=r1']) {
      requestHeaders.set(RETURN_PATH_HEADER, page);
      await expect(requireSession()).resolves.toMatchObject({ userId: USER_ID });
    }
    requestHeaders.set(RETURN_PATH_HEADER, '/account/terms');
    await expect(requireSession()).rejects.toThrow(PAUSED_PAGE);
  });

  it('reads as signed in on the entry and sign-in pages, which send it on, and on no page that merely starts like one', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    paused();

    for (const page of ['/', '/sign-in', '/sign-in?next=%2Fsupport']) {
      requestHeaders.set(RETURN_PATH_HEADER, page);
      await expect(getSession(), page).resolves.toMatchObject({ userId: USER_ID });
    }
    for (const page of ['/sign-in-help', '/supporters', '/account/supportive']) {
      requestHeaders.set(RETURN_PATH_HEADER, page);
      await expect(getSession(), page).resolves.toBeNull();
    }
  });

  it('reads as signed out on another public page, and to the proxy, and still signed in to the shell with the pause', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    requestHeaders.set(RETURN_PATH_HEADER, '/compendium');
    await expect(getSession()).resolves.toMatchObject({ userId: USER_ID });

    paused();

    await expect(getSession()).resolves.toBeNull();
    await expect(sessionFromHeaders(requestHeaders)).resolves.toBeNull();
    await expect(getShellSession()).resolves.toEqual({
      session: { userId: USER_ID, role: 'user' },
      accessPause: { until: UNTIL },
    });
  });

  it('is an impersonation’s too: the admin is shown the paused page', async () => {
    const result = betterAuthSession('user');
    getSessionMock.mockResolvedValue({
      ...result,
      session: { ...result.session, impersonatedBy: 'admin-id' },
    });
    requestHeaders.set(RETURN_PATH_HEADER, '/coven/wyrdwood');
    paused();

    await expect(requireSignedIn()).rejects.toThrow(PAUSED_PAGE);
  });

  it('leaves an unpaused session’s shell without a pause', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));

    await expect(getShellSession()).resolves.toEqual({
      session: { userId: USER_ID, role: 'user' },
    });
  });
});

describe('requireSession', () => {
  it('returns the session when there is one, without redirecting', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    await expect(requireSession()).resolves.toEqual({ userId: USER_ID, role: 'user' });
  });

  // A cookie the proxy let through and Better Auth rejected — expired, revoked,
  // forged. The proxy forwarded the path, since a page cannot read its own URL.
  it('redirects to /sign-in with the return path the proxy forwarded', async () => {
    getSessionMock.mockResolvedValue(null);
    requestHeaders.set(RETURN_PATH_HEADER, '/coven/hearth/grimoire?tab=mine');

    await expect(requireSession()).rejects.toThrow(
      `redirect:/sign-in?next=${encodeURIComponent('/coven/hearth/grimoire?tab=mine')}`,
    );
  });

  it('sends the visitor to the bare sign-in page when no return path was forwarded', async () => {
    getSessionMock.mockResolvedValue(null);
    await expect(requireSession()).rejects.toThrow(/^redirect:\/sign-in$/);
  });

  it('does not trust a forwarded return path that leaves the site', async () => {
    getSessionMock.mockResolvedValue(null);
    requestHeaders.set(RETURN_PATH_HEADER, '//evil.example');
    await expect(requireSession()).rejects.toThrow(/^redirect:\/sign-in$/);
  });

  // An unverified account is provisional and can do nothing else, so every page but the email
  // page sends it there, with its own path to come back to once the address is proved.
  describe('an unverified account', () => {
    beforeEach(() => {
      getSessionMock.mockResolvedValue(betterAuthSession('user', false));
    });

    it('is sent to the email page with the return path the proxy forwarded', async () => {
      requestHeaders.set(RETURN_PATH_HEADER, '/coven/hearth?tab=mine');

      await expect(requireSession()).rejects.toThrow(
        `redirect:/account/email?next=${encodeURIComponent('/coven/hearth?tab=mine')}`,
      );
    });

    it('reaches the email page itself, whatever its query', async () => {
      requestHeaders.set(RETURN_PATH_HEADER, '/account/email?next=%2Fcoven&error=TOKEN_EXPIRED');

      await expect(requireSession()).resolves.toEqual({
        userId: USER_ID,
        role: 'user',
        emailUnverified: true,
      });
    });
  });

  // An account that has not agreed to all three versions in force reaches the acceptance page and nothing else; the same account,
  // having agreed, passes the same page, so the redirect is the guard's doing and nothing else's.
  describe.each([
    ['never agreed', null],
    ['agreed to an earlier terms version', { ...IN_FORCE, terms: IN_FORCE.terms - 1 }],
    [
      'agreed to an earlier disclaimer version alone',
      { ...IN_FORCE, disclaimer: IN_FORCE.disclaimer - 1 },
    ],
    [
      'agreed to an earlier code of ethics version alone',
      { ...IN_FORCE, ethics: IN_FORCE.ethics - 1 },
    ],
  ])('an account that %s', (_label, stored) => {
    beforeEach(() => {
      getSessionMock.mockResolvedValue(betterAuthSession('user', true, new Date(), stored));
    });

    it('is sent to the acceptance page with the return path the proxy forwarded', async () => {
      requestHeaders.set(RETURN_PATH_HEADER, '/coven/hearth?tab=mine');

      await expect(requireSession()).rejects.toThrow(
        `redirect:/account/terms?next=${encodeURIComponent('/coven/hearth?tab=mine')}`,
      );
    });

    it('passes that page once it has agreed to the current version', async () => {
      requestHeaders.set(RETURN_PATH_HEADER, '/coven/hearth?tab=mine');
      getSessionMock.mockResolvedValue(betterAuthSession('user', true, new Date(), IN_FORCE));

      await expect(requireSession()).resolves.toEqual({ userId: USER_ID, role: 'user' });
    });

    it('reaches the acceptance page itself, whatever its query', async () => {
      requestHeaders.set(RETURN_PATH_HEADER, '/account/terms?next=%2Fcoven');

      await expect(requireSession()).resolves.toEqual({ userId: USER_ID, role: 'user' });
    });

    it('is sent there by the admin guard too', async () => {
      getSessionMock.mockResolvedValue(betterAuthSession('admin', true, new Date(), stored));

      await expect(requireAdminSession()).rejects.toThrow('redirect:/account/terms');
    });
  });

  it('lets an unverified, unagreed account reach the email page, so the two redirects never chase each other', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user', false, new Date(), null));
    requestHeaders.set(RETURN_PATH_HEADER, '/account/email?next=%2Fcoven');

    await expect(requireSession()).resolves.toEqual({
      userId: USER_ID,
      role: 'user',
      emailUnverified: true,
    });
  });

  it('asks an unverified account for its address first, then the terms', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user', false, new Date(), null));
    requestHeaders.set(RETURN_PATH_HEADER, '/coven');

    await expect(requireSession()).rejects.toThrow(
      `redirect:/account/email?next=${encodeURIComponent('/coven')}`,
    );
  });

  it.each([
    ['terms', { ...IN_FORCE, terms: IN_FORCE.terms + 1 }],
    ['disclaimer', { ...IN_FORCE, disclaimer: IN_FORCE.disclaimer + 1 }],
    ['code of ethics', { ...IN_FORCE, ethics: IN_FORCE.ethics + 1 }],
  ])(
    'sends an account that agreed to the versions in force there again once a newer %s is published',
    async (_label, moved) => {
      getSessionMock.mockResolvedValue(betterAuthSession('user', true, new Date(), IN_FORCE));
      requestHeaders.set(RETURN_PATH_HEADER, '/coven');
      await expect(requireSession()).resolves.toEqual({ userId: USER_ID, role: 'user' });

      currentAgreementVersionMock.mockResolvedValueOnce(moved);

      await expect(requireSession()).rejects.toThrow(
        `redirect:/account/terms?next=${encodeURIComponent('/coven')}`,
      );
    },
  );
});

describe('sessionAgreedVersion', () => {
  it('is the three versions the account stored, with no query of its own', async () => {
    getSessionMock.mockResolvedValue(
      betterAuthSession('user', true, new Date(), { terms: 3, disclaimer: 1, ethics: 2 }),
    );

    await expect(sessionAgreedVersion()).resolves.toEqual({ terms: 3, disclaimer: 1, ethics: 2 });
  });

  it('is nulls for an account that never agreed, and absent signed out', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user', true, new Date(), null));
    await expect(sessionAgreedVersion()).resolves.toEqual({
      terms: null,
      disclaimer: null,
      ethics: null,
    });

    getSessionMock.mockResolvedValue(null);
    await expect(sessionAgreedVersion()).resolves.toBeUndefined();
  });
});

// The `/keepers` guard: a signed-in non-keeper is answered with Next's 403 page rather than a
// redirect or a 404, since everyone knows the path exists (claude-docs/auth/admin-guard.md, "The admin guard").
describe('requireAdminSession', () => {
  it('returns the session of a keeper, without redirecting or refusing', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('admin'));
    await expect(requireAdminSession()).resolves.toEqual({ userId: USER_ID, role: 'admin' });
  });

  it('answers a signed-in user who is not a keeper with the forbidden page', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    requestHeaders.set(RETURN_PATH_HEADER, '/keepers');

    // Why the refusal could have been anything else: the session is live and
    // verified, so requireSession() lets it through, and only the role differs
    // from the admin above.
    await expect(requireSession()).resolves.toEqual({ userId: USER_ID, role: 'user' });
    await expect(requireAdminSession()).rejects.toThrow('forbidden');
  });

  it('answers a curator with the forbidden page, whom the curation guard admits', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('curator'));

    await expect(requireCuratorSession()).resolves.toEqual({ userId: USER_ID, role: 'curator' });
    await expect(requireAdminSession()).rejects.toThrow('forbidden');
  });
});

// A curator or a keeper passes; anyone else gets the forbidden page (claude-docs/auth/admin-guard.md).
describe('requireCuratorSession', () => {
  it.each([
    ['a curator', 'curator'],
    ['an admin', 'admin'],
  ])('returns the session of %s', async (_who, role) => {
    getSessionMock.mockResolvedValue(betterAuthSession(role));

    await expect(requireCuratorSession()).resolves.toEqual({ userId: USER_ID, role });
  });

  it('answers a signed-in user who holds no site role with the forbidden page', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    requestHeaders.set(RETURN_PATH_HEADER, '/keepers');

    await expect(requireSession()).resolves.toEqual({ userId: USER_ID, role: 'user' });
    await expect(requireCuratorSession()).rejects.toThrow('forbidden');
  });
});

describe('a staff account without a second factor', () => {
  const gated = (role: 'admin' | 'curator') =>
    betterAuthSession(role, true, new Date(), IN_FORCE, false);
  const GATE = /^redirect:\/account\/second-factor-required(\?|$)/;

  it.each([
    ['a keeper', 'admin'],
    ['a curator', 'curator'],
  ] as const)('builds %s a user session naming the held role', async (_who, role) => {
    getSessionMock.mockResolvedValue(gated(role));

    await expect(getSession()).resolves.toEqual({
      userId: USER_ID,
      role: 'user',
      awaitingSecondFactor: role,
    });
    expect(accountHoldsPasskeyMock).toHaveBeenCalledWith(USER_ID);
  });

  it('leaves a keeper holding a passkey unmarked', async () => {
    getSessionMock.mockResolvedValue(gated('admin'));
    accountHoldsPasskeyMock.mockResolvedValue(true);

    await expect(getSession()).resolves.toEqual({ userId: USER_ID, role: 'admin' });
    expect(accountHoldsPasskeyMock).toHaveBeenCalledWith(USER_ID);
  });

  it('asks after a passkey only for staff with two-factor off', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('admin'));
    await expect(getSession()).resolves.toEqual({ userId: USER_ID, role: 'admin' });

    getSessionMock.mockResolvedValue(betterAuthSession('user', true, new Date(), IN_FORCE, false));
    await expect(getSession()).resolves.toEqual({ userId: USER_ID, role: 'user' });

    expect(accountHoldsPasskeyMock).not.toHaveBeenCalled();
  });

  it.each([
    ['requireAdminSession', 'a keeper', 'admin', () => requireAdminSession()],
    ['requireCuratorSession', 'a keeper', 'admin', () => requireCuratorSession()],
    ['requireCuratorSession', 'a curator', 'curator', () => requireCuratorSession()],
  ] as const)('%s sends %s to the second-factor page', async (_guard, _who, role, guard) => {
    getSessionMock.mockResolvedValue(gated(role));
    requestHeaders.set(RETURN_PATH_HEADER, '/keepers');

    // The session itself is admitted, so the redirect is the guard's.
    await expect(requireSession()).resolves.toMatchObject({ userId: USER_ID });
    await expect(guard()).rejects.toThrow(GATE);
  });

  it.each([
    ['a keeper', 'admin'],
    ['a curator', 'curator'],
  ] as const)(
    'requireStaffHelpSession admits %s held back, where requireCuratorSession does not',
    async (_who, role) => {
      getSessionMock.mockResolvedValue(gated(role));
      requestHeaders.set(RETURN_PATH_HEADER, '/keepers');
      await expect(requireCuratorSession()).rejects.toThrow(GATE);

      await expect(requireStaffHelpSession()).resolves.toEqual({
        userId: USER_ID,
        role: 'user',
        awaitingSecondFactor: role,
      });
    },
  );

  it('answers a signed-in user who holds no site role at requireStaffHelpSession with the forbidden page', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));

    await expect(requireStaffHelpSession()).rejects.toThrow('forbidden');
  });

  // A second step would not make a curator a keeper.
  it('answers a curator without a second factor at the keepers guard with the forbidden page', async () => {
    getSessionMock.mockResolvedValue(gated('curator'));

    await expect(requireAdminSession()).rejects.toThrow('forbidden');
  });
});

const row = (id: string, providerId: string) => ({
  id,
  providerId,
  accountId: `${providerId}-account`,
  userId: USER_ID,
  createdAt: new Date(),
  updatedAt: new Date(),
  scopes: [],
});

describe('linkedAccounts', () => {
  it('asks Better Auth with the request headers and keeps the row id and provider', async () => {
    listUserAccountsMock.mockResolvedValue([row('a-1', 'discord'), row('a-2', 'microsoft')]);

    await expect(linkedAccounts()).resolves.toEqual([
      { id: 'a-1', providerId: 'discord' },
      { id: 'a-2', providerId: 'microsoft' },
    ]);
    expect(listUserAccountsMock).toHaveBeenCalledWith({ headers: requestHeaders });
  });

  it('leaves out the password and a provider outside the roster', async () => {
    listUserAccountsMock.mockResolvedValue([row('a-1', 'google'), row('a-2', 'credential')]);

    await expect(linkedAccounts()).resolves.toEqual([{ id: 'a-1', providerId: 'google' }]);
  });
});

describe('hasPassword', () => {
  it('is true when Better Auth holds a password row for the account', async () => {
    listUserAccountsMock.mockResolvedValue([row('a-1', 'google'), row('a-2', 'credential')]);

    await expect(hasPassword()).resolves.toBe(true);
    expect(listUserAccountsMock).toHaveBeenCalledWith({ headers: requestHeaders });
  });

  it('is false for an account with providers alone', async () => {
    listUserAccountsMock.mockResolvedValue([row('a-1', 'google'), row('a-2', 'discord')]);

    await expect(hasPassword()).resolves.toBe(false);
  });
});

// The account page withholds Remove on a session older than Better Auth's freshness window,
// which /unlink-account would refuse anyway: the same check, made before the button is offered.
describe('sessionIsFresh', () => {
  const TWO_DAYS_AGO = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);

  it('is true for a session younger than the freshness window', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    await expect(sessionIsFresh()).resolves.toBe(true);
  });

  it('is false for a session older than it, and with no session at all', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user', true, TWO_DAYS_AGO));
    await expect(sessionIsFresh()).resolves.toBe(false);
    getSessionMock.mockResolvedValue(null);
    await expect(sessionIsFresh()).resolves.toBe(false);
  });

  it('is always true when the window is turned off, as Better Auth reads 0', async () => {
    const config = (await auth.$context).sessionConfig;
    const window = config.freshAge;
    config.freshAge = 0;
    try {
      getSessionMock.mockResolvedValue(betterAuthSession('user', true, TWO_DAYS_AGO));
      await expect(sessionIsFresh()).resolves.toBe(true);
    } finally {
      config.freshAge = window;
    }
  });
});

// The `/coven/[slug]` guard: a slug that names no coven the user is in is a 404, not a 403. A slug
// is a guess at someone's private data, so the answer must not confirm it exists
// (claude-docs/auth/coven-guard.md).
describe('requireCovenMembership', () => {
  beforeEach(() => {
    membershipBySlugMock.mockReset();
  });

  it('returns the workspace and proof the service admits a member with', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    const admitted = { workspace: { id: 'w' }, membership: { workspaceId: 'w' } };
    membershipBySlugMock.mockResolvedValue(admitted);

    await expect(requireCovenMembership('whitethorn-coven')).resolves.toBe(admitted);
    expect(membershipBySlugMock).toHaveBeenCalledWith(
      { userId: USER_ID, role: 'user' },
      'whitethorn-coven',
    );
  });

  it('answers the service refusing with the 404, never the forbidden page', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    membershipBySlugMock.mockRejectedValue(new Forbidden());

    await expect(requireCovenMembership('whitethorn-coven')).rejects.toThrow('not-found');
  });

  it('sends a member whose access to the coven is paused to its paused page, where a stranger at the same slug gets the 404', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    membershipBySlugMock.mockRejectedValueOnce(new AccessPaused(new Date('2099-01-01T00:00:00Z')));
    await expect(requireCovenMembership('whitethorn-coven')).rejects.toThrow(
      'redirect:/coven-paused/whitethorn-coven',
    );

    membershipBySlugMock.mockRejectedValueOnce(new Forbidden());
    await expect(requireCovenMembership('whitethorn-coven')).rejects.toThrow('not-found');
  });

  it('sends a member at an old address to the same path and query at the current one', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    requestHeaders.set(RETURN_PATH_HEADER, '/coven/old-thorn/grimoire/spell-id?tab=steps');
    membershipBySlugMock.mockRejectedValueOnce(new CovenMoved('whitethorn-coven'));

    await expect(requireCovenMembership('old-thorn')).rejects.toThrow(
      'redirect:/coven/whitethorn-coven/grimoire/spell-id?tab=steps',
    );
  });

  it('sends a member at an old address to the current coven page when no return path was forwarded', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    requestHeaders.delete(RETURN_PATH_HEADER);
    membershipBySlugMock.mockRejectedValueOnce(new CovenMoved('whitethorn-coven'));

    await expect(requireCovenMembership('old-thorn')).rejects.toThrow(
      'redirect:/coven/whitethorn-coven',
    );
  });

  it('lets any other failure through as itself', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user'));
    membershipBySlugMock.mockRejectedValue(new Error('database down'));

    await expect(requireCovenMembership('whitethorn-coven')).rejects.toThrow('database down');
  });
});

// The front page offers an unverified account the email page rather than a page
// that would send it there, so it asks the same per-request lookup.
describe('sessionIsVerified', () => {
  it('is true for a verified address, false for an unverified one and with no session', async () => {
    getSessionMock.mockResolvedValue(betterAuthSession('user', true));
    await expect(sessionIsVerified()).resolves.toBe(true);
    getSessionMock.mockResolvedValue(betterAuthSession('user', false));
    await expect(sessionIsVerified()).resolves.toBe(false);
    getSessionMock.mockResolvedValue(null);
    await expect(sessionIsVerified()).resolves.toBe(false);
  });
});
