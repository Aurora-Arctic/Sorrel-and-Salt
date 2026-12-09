import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import postgres from 'postgres';
import { setupServer } from 'msw/node';
import { PROVIDER_CREDENTIALS, cookieHeader, signIn as oauthSignIn } from '../support/oauth';
import { asTouch } from '../support/db/touch-row';
import { importAuth } from '../support/auth-module';
import {
  get,
  post,
  postStoredIdentifiers,
  pwnedRange,
  resetTokenIn,
  resetWith,
} from '../support/password';
import type { AuthInstance } from '../support/types';
import { useTestDatabase } from '../support/db/database';
import {
  deleteVerificationsOf,
  verificationRowsOf,
  verificationsHold,
} from '../support/db/verification-rows';

// Password lockout (@story-72) through Better Auth's real `/sign-in/email`: the per-account lock in DESIGN.md §8, "Passwords", and
// claude-docs/auth/passwords.md, "Lockout". Counts are seeded in SQL rather than reached by a hundred sign-ins.

vi.mock('@/lib/mail', () => import('../support/mail'));
// Imported after `importAuth` resets the module registry, so it is the instance `@/lib/auth` sends through.
let send: (typeof import('../support/mail'))['send'];
// A secret-link mail is tried once through the mocked `send` while MAIL_TRANSPORT is unset; its job is tests/workflows/secret-link-mail.test.ts.
vi.stubEnv('MAIL_TRANSPORT', '');

const DOMAIN = '@password-lockout.test';
const OWNER = `owner${DOMAIN}`;
const OTHER = `other${DOMAIN}`;
const PROVIDER_ONLY = `provider-only${DOMAIN}`;
const RIGHT = 'Testwort crowns the eastern hedge';
const WRONG = 'Testwort climbs the western wall';
const NEW = 'Testwort sleeps beneath the elder';

let sql: ReturnType<typeof postgres>;

useTestDatabase((client) => {
  sql = client;
});

const server = setupServer(pwnedRange([], []));
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

let auth: AuthInstance;
let ownerHash: string;
beforeAll(async () => {
  auth = await importAuth(PROVIDER_CREDENTIALS);
  ({ send } = await import('../support/mail'));
  // Each sign-up pays the real password hash, which is under test, so the two accounts are made once per file.
  await verifiedAccount(OWNER);
  await verifiedAccount(OTHER);
  [{ password: ownerHash }] = await sql`
    select password from accounts
    where provider_id = 'credential' and user_id = (select id from users where email = ${OWNER})
  `;
});

// Puts back what a test may change: the counts, sessions, a linked provider, and the owner's password after a reset or change.
beforeEach(async () => {
  const mine = sql`select id from users where email like ${`%${DOMAIN}`}`;
  await sql`delete from sign_in_failures where user_id in (${mine})`;
  await sql`delete from sessions where user_id in (${mine})`;
  await sql`delete from accounts where user_id in (${mine}) and provider_id <> 'credential'`;
  await sql`
    update accounts set password = ${ownerHash}
    where provider_id = 'credential' and password is distinct from ${ownerHash}
      and user_id = (select id from users where email = ${OWNER})
  `;
  await deleteVerificationsOf(sql, DOMAIN);
  send.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

const signIn = (password: string, email = OWNER) =>
  post(auth, '/sign-in/email', { email, password });

async function verifiedAccount(email: string) {
  const response = await post(auth, '/sign-up/email', {
    name: 'Fixture Person',
    email,
    password: RIGHT,
  });
  expect(response.status, await response.clone().text()).toBe(200);
  await asTouch(sql, (tx) => tx`update users set email_verified = true where email = ${email}`);
  send.mockReset();
}

async function seedFailures(count: number, email = OWNER) {
  await sql`
    insert into sign_in_failures (user_id, count)
    select id, ${count} from users where email = ${email}
    on conflict (user_id) do update set count = excluded.count, locked_until = null
  `;
}

async function failureRow(email = OWNER) {
  const [row] = await sql`
    select count, locked_until from sign_in_failures
    where user_id = (select id from users where email = ${email})
  `;
  return row as { count: number; locked_until: Date | null } | undefined;
}

async function removeRow(email = OWNER) {
  await sql`delete from sign_in_failures where user_id = (select id from users where email = ${email})`;
}

/** Moves the lock into the past, so no timer needs faking inside scrypt. */
async function expireLock(email = OWNER) {
  await sql`
    update sign_in_failures set locked_until = now() - interval '1 second'
    where user_id = (select id from users where email = ${email})
  `;
}

async function observable(response: Response) {
  const headers = [...response.headers.entries()].filter(([name]) => name !== 'date');
  return { status: response.status, headers, body: await response.text() };
}

describe('Story 72: wrong passwords lock the account', () => {
  it('locks for a minute at the fifth wrong password: the right one is refused within it and accepted after', async () => {
    await seedFailures(4);
    expect((await signIn(WRONG)).status).toBe(401);

    const row = await failureRow();
    expect(row?.count).toBe(5);
    const minute = row!.locked_until!.getTime() - Date.now();
    expect(minute).toBeGreaterThan(55_000);
    expect(minute).toBeLessThanOrEqual(60_000);
    expect((await signIn(RIGHT)).status).toBe(401);

    await expireLock();
    expect((await signIn(RIGHT)).status).toBe(200);
  });

  it('does not lock below five', async () => {
    await seedFailures(3);
    expect((await signIn(WRONG)).status).toBe(401);
    expect((await failureRow())?.locked_until).toBeNull();
    expect((await signIn(RIGHT)).status).toBe(200);
  });

  it.each([
    [10, 5],
    [15, 15],
    [20, 60],
    [25, 60],
    [100, 60],
  ])(
    'locks for longer at each fifth failure, up to an hour: at the %ith, %i minutes',
    async (count, minutes) => {
      await seedFailures(count - 1);
      expect((await signIn(WRONG)).status).toBe(401);
      const until = (await failureRow())!.locked_until!.getTime() - Date.now();
      expect(until).toBeGreaterThan(minutes * 60_000 - 5_000);
      expect(until).toBeLessThanOrEqual(minutes * 60_000);
    },
  );

  it('never switches the password off: past a hundred failures the right one signs in once the lock ends', async () => {
    await seedFailures(199);
    expect((await signIn(WRONG)).status).toBe(401);
    // The precondition: the two hundredth failure started a lock, and it refuses the right password.
    expect((await failureRow())?.count).toBe(200);
    expect((await signIn(RIGHT)).status).toBe(401);

    await expireLock();
    expect((await signIn(RIGHT)).status).toBe(200);
  });

  it('does not count attempts made during a lock', async () => {
    await seedFailures(4);
    await signIn(WRONG);
    await signIn(WRONG);
    await signIn(RIGHT);
    expect((await failureRow())?.count).toBe(5);
  });

  it('clears the count on a successful sign-in', async () => {
    await seedFailures(3);
    expect((await signIn(RIGHT)).status).toBe(200);
    expect(await failureRow()).toBeUndefined();
  });
});

describe('Story 72: a lock is the account’s alone', () => {
  it('leaves another account signing in', async () => {
    await seedFailures(4);
    await signIn(WRONG);
    expect((await signIn(RIGHT)).status).toBe(401);

    expect((await signIn(RIGHT, OTHER)).status).toBe(200);
  });

  it('leaves the same account’s provider sign-in open', async () => {
    await seedFailures(99);
    await signIn(WRONG);
    expect((await signIn(RIGHT)).status).toBe(401);

    const response = await oauthSignIn(auth, server, 'google', {
      sub: 'g-password-lockout',
      email: OWNER,
      verified: true,
    });
    const session = await get(auth, '/get-session', cookieHeader(response));
    expect(((await session.json()) as { user?: { email: string } } | null)?.user?.email).toBe(
      OWNER,
    );
  });

  it('counts nothing against an account that holds no password', async () => {
    await oauthSignIn(auth, server, 'google', {
      sub: 'g-password-lockout-only',
      email: PROVIDER_ONLY,
      verified: true,
    });
    // Precondition: the address has an account, with a provider row and no password row.
    const accounts = await sql`
      select provider_id from accounts where user_id = (select id from users where email = ${PROVIDER_ONLY})
    `;
    expect(accounts.map((row) => row.provider_id)).toEqual(['google']);
    send.mockReset();

    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await signIn(WRONG, PROVIDER_ONLY)).status).toBe(401);
    }
    expect(await failureRow(PROVIDER_ONLY)).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  });
});

describe('Story 72: a lock looks like a wrong password', () => {
  it('answers a locked account’s right password exactly as a wrong password and an unknown address', async () => {
    await seedFailures(99);
    await signIn(WRONG);
    // The precondition: the lock is on, and the password it refuses is right.
    expect((await failureRow())?.locked_until?.getTime()).toBeGreaterThan(Date.now());
    const locked = await observable(await signIn(RIGHT));

    const wrong = await observable(await signIn(WRONG, OTHER));
    const unknown = await observable(await signIn(RIGHT, `nobody${DOMAIN}`));

    expect(locked.status).toBe(401);
    expect(locked).toEqual(wrong);
    expect(locked).toEqual(unknown);

    await removeRow();
    expect((await signIn(RIGHT)).status).toBe(200);
  });
});

describe('Story 72: a wrong current password at a change counts', () => {
  async function signedInCookie(): Promise<string> {
    const response = await signIn(RIGHT);
    expect(response.status, await response.clone().text()).toBe(200);
    return cookieHeader(response);
  }

  const change = (cookie: string, currentPassword: string) =>
    post(auth, '/change-password', { currentPassword, newPassword: NEW }, cookie);

  it('counts a wrong current password as a failure, and locks at the fifth', async () => {
    const cookie = await signedInCookie();
    // The precondition: the sign-in that made the session left no count behind.
    expect(await failureRow()).toBeUndefined();
    await seedFailures(4);

    expect((await change(cookie, WRONG)).status).toBe(400);
    const row = await failureRow();
    expect(row?.count).toBe(5);
    expect(row?.locked_until?.getTime()).toBeGreaterThan(Date.now());
    expect((await signIn(RIGHT)).status).toBe(401);
  });

  it('refuses the right current password during a lock as a wrong one, without counting it', async () => {
    const cookie = await signedInCookie();
    await seedFailures(4);
    await signIn(WRONG);

    const locked = await change(cookie, RIGHT);
    expect(locked.status).toBe(400);
    expect(((await locked.json()) as { code: string }).code).toBe('INVALID_PASSWORD');
    expect((await failureRow())?.count).toBe(5);

    await removeRow();
    expect((await change(cookie, RIGHT)).status).toBe(200);
  });

  it('clears the count on a change made with the right current password', async () => {
    const cookie = await signedInCookie();
    await seedFailures(3);
    expect((await change(cookie, RIGHT)).status).toBe(200);
    expect(await failureRow()).toBeUndefined();
  });
});

describe('Story 72: a reset clears the count', () => {
  it('clears a count below any lock once a reset completes', async () => {
    await seedFailures(3);
    expect((await post(auth, '/request-password-reset', { email: OWNER })).status).toBe(200);
    const text = send.mock.calls[send.mock.calls.length - 1][0].text;
    const token = text.match(/\/reset-password\/([^\s\]?]+)/)![1];
    expect((await failureRow())?.count).toBe(3);

    expect((await post(auth, '/reset-password', { token, newPassword: NEW })).status).toBe(200);
    expect(await failureRow()).toBeUndefined();
  });
});

describe('Story 72: a lock lifts on its own', () => {
  it('forgets the count after a day with no failure, so the next wrong password starts again at one', async () => {
    await seedFailures(4);
    // Only the clock is faked, so scrypt's own timers run; the day passes for the app, not the database.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 25 * 60 * 60_000 });

    expect((await signIn(WRONG)).status).toBe(401);

    const row = await failureRow();
    expect(row?.count).toBe(1);
    expect(row?.locked_until).toBeNull();
    expect((await signIn(RIGHT)).status).toBe(200);
  });

  it('keeps the count within the day, so the fifth failure still locks', async () => {
    await seedFailures(4);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 23 * 60 * 60_000 });

    expect((await signIn(WRONG)).status).toBe(401);

    expect((await failureRow())?.count).toBe(5);
    expect((await signIn(RIGHT)).status).toBe(401);
  });
});

describe('Story 72: a lock is mailed to the account', () => {
  const lockMails = () =>
    send.mock.calls
      .map(([message]) => message)
      .filter((message) => /paused/i.test(message.subject));

  it.each([
    [5, '1 minute'],
    [10, '5 minutes'],
    [20, '1 hour'],
  ])(
    'mails the owner once at the %ith failure, saying the lock lasts %s',
    async (count, length) => {
      await seedFailures(count - 1);

      await signIn(WRONG);
      await signIn(WRONG);
      await signIn(RIGHT);

      const mails = lockMails();
      expect(mails).toHaveLength(1);
      expect(mails[0].to).toBe(OWNER);
      expect(mails[0].text).toContain(length);
    },
  );

  it('carries a reset link that works during the lock, and the reset lifts it', async () => {
    await seedFailures(4);
    await signIn(WRONG);
    expect((await signIn(RIGHT)).status).toBe(401);

    const token = lockMails()[0].text.match(/\/reset-password\/([^\s\]?]+)/)![1];
    expect((await post(auth, '/reset-password', { token, newPassword: NEW })).status).toBe(200);

    expect(await failureRow()).toBeUndefined();
    expect((await signIn(NEW)).status).toBe(200);
  });

  const ownerId = async () =>
    (await sql`select id from users where email = ${OWNER}`)[0]!.id as string;

  it('holds the mailed token in no column of any verification row, and the token still sets the password', async () => {
    await seedFailures(4);
    await signIn(WRONG);
    const token = resetTokenIn(lockMails()[0].text)!;
    // Precondition: the account holds a row for the mailed token to be redeemed against.
    expect((await verificationRowsOf(sql, await ownerId())).length).toBeGreaterThan(0);

    expect(await verificationsHold(sql, token)).toBe(false);
    expect((await resetWith(auth, token, NEW)).status).toBe(200);
    expect((await signIn(NEW)).status).toBe(200);
  });

  it('refuses every stored identifier of the locked account posted back as a token, whole or without its prefix, and keeps the rows', async () => {
    await seedFailures(4);
    await signIn(WRONG);
    const token = resetTokenIn(lockMails()[0].text)!;
    const id = await ownerId();
    const before = await verificationRowsOf(sql, id);
    // Precondition: there is a stored identifier to post back.
    expect(before.length).toBeGreaterThan(0);

    const answers = await postStoredIdentifiers(
      auth,
      before.map((row) => row.identifier),
      NEW,
    );

    expect(
      answers.filter((answer) => answer.status !== 400 || answer.code !== 'INVALID_TOKEN'),
    ).toEqual([]);
    expect(await verificationRowsOf(sql, id)).toEqual(before);
    // The mailed token, which no row holds, is what still works.
    expect((await resetWith(auth, token, NEW)).status).toBe(200);
    expect((await signIn(NEW)).status).toBe(200);
  });

  it('takes the mailed token once: a second reset with it is refused', async () => {
    await seedFailures(4);
    await signIn(WRONG);
    const token = lockMails()[0].text.match(/\/reset-password\/([^\s\]?]+)/)![1];
    expect((await post(auth, '/reset-password', { token, newPassword: NEW })).status).toBe(200);

    const again = await post(auth, '/reset-password', { token, newPassword: WRONG });

    expect(again.status).not.toBe(200);
    expect((await signIn(WRONG)).status).toBe(401);
    expect((await signIn(NEW)).status).toBe(200);
  });

  it('mails the first lock of a series only: a second lock within the day sends nothing', async () => {
    await seedFailures(4);
    await signIn(WRONG);
    expect(lockMails()).toHaveLength(1);

    await expireLock();
    for (let attempt = 0; attempt < 5; attempt += 1) await signIn(WRONG);

    // Precondition: the five guesses started a second lock, which would have been mailed.
    const row = await failureRow();
    expect(row?.count).toBe(10);
    expect(row!.locked_until!.getTime()).toBeGreaterThan(Date.now());
    expect(lockMails()).toHaveLength(1);
  });

  it('mails a lock again once the previous lock is more than a day old', async () => {
    await seedFailures(9);
    await sql`
      update sign_in_failures set locked_until = now() - interval '25 hours'
      where user_id = (select id from users where email = ${OWNER})
    `;

    await signIn(WRONG);

    expect((await failureRow())?.count).toBe(10);
    expect(lockMails()).toHaveLength(1);
  });

  it('sends nothing for a wrong password below a lock', async () => {
    await seedFailures(2);
    await signIn(WRONG);
    expect(send).not.toHaveBeenCalled();
  });

  it('sends nothing for an address with no account', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await signIn(WRONG, `nobody${DOMAIN}`)).status).toBe(401);
    }
    expect(send).not.toHaveBeenCalled();
  });
});
