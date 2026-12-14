import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import postgres from 'postgres';
import { setupServer } from 'msw/node';

import {
  CleanRefused,
  SIGN_IN_ROWS,
  clearFromEnvironment,
  clearSignInRows,
} from '../../scripts/clear-sign-in-rows';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { base32 } from '@better-auth/utils/base32';

import { SIGNED_OUT_SENDER_ID } from '../../src/lib/support-sender';
import { A, B, C, D, E, F } from '../support/as-user';
import { importAuth } from '../support/auth-module';
import { useTestDatabase } from '../support/db/database';
import { insertPasskey } from '../support/db/insert-passkey';
import { insertSupportRequest } from '../support/db/insert-support-request';
import { insertWorkspace } from '../support/db/insert-workspace';
import { PROVIDER_CREDENTIALS, cookieHeader } from '../support/oauth';
import { post, pwnedRange } from '../support/password';
import { totpCode, wrongTotpCode } from '../support/two-factor';
import type { AuthInstance } from '../support/types';

// The clean that empties a database copy's sign-in rows and adds a test Keeper (claude-docs/design-decisions/auth.md,
// "The sign-in secret and the data copies in staging and hotfix previews"). The test database stands in for the copy.

vi.mock('@/lib/mail', () => import('../support/mail'));
vi.stubEnv('MAIL_TRANSPORT', '');

const PASSWORD = 'Testwort keeps the staging gate';
const ROTATED = 'Testwort guards the second gate';

// The copy's sign-in secret, which the auth module below runs under too, so it reads what the clean encrypts.
const SIGN_IN_SECRET = 'testwort-copy-sign-in-secret-0123456789abcdef0123456789';
// Authenticator keys as an app takes them: base32 without padding. ASCII underneath, so `totpCode` can read them.
const TOTP_SECRET = base32.encode('Testwort keeper key!', { padding: false });
const ROTATED_TOTP_SECRET = base32.encode('Testwort second key!', { padding: false });
const authenticator = (secret: string) => `otpauth://totp/Testwort?secret=${secret}`;

// The database is cloned once per file, so each test names a Keeper of its own and no earlier clean's Keeper is in
// its counts.
let keeperNumber = 0;
let KEEPER = { email: '', password: PASSWORD, totpSecret: TOTP_SECRET };
beforeEach(() => {
  keeperNumber += 1;
  KEEPER = {
    email: `test-keeper-${keeperNumber}@clear-sign-in-rows.test`,
    password: PASSWORD,
    totpSecret: TOTP_SECRET,
  };
});

// `.invalid` never resolves: production's address is compared, never dialled.
const ELSEWHERE =
  'postgresql://main_owner:np_Main5@ep-testwort-main-a1b2c3-pooler.us-east-2.aws.neon.invalid/neondb';

let sql: ReturnType<typeof postgres>;

useTestDatabase((client) => {
  sql = client;
});

// The template seeds no demo coven, and the clean seats its Keeper in one.
let demoCovenId: string;
beforeAll(async () => {
  demoCovenId = await insertWorkspace(sql, 'Testwort Demo Coven', [], { demo: true });
});

const server = setupServer(pwnedRange([], []));
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

let auth: AuthInstance;
let requestSession: typeof import('@/lib/request-session');
beforeAll(async () => {
  // An empty list leaves the one secret as version 1, as on a copy that is not mid-rotation.
  auth = await importAuth({
    ...PROVIDER_CREDENTIALS,
    BETTER_AUTH_SECRET: SIGN_IN_SECRET,
    BETTER_AUTH_SECRETS: '',
  });
  // From the registry the auth import just filled, so it reads sessions through that auth.
  requestSession = await import('@/lib/request-session');
});

/** This test database's address, which `db-runner.ts` points DATABASE_URL at. */
function target(): string {
  return process.env.DATABASE_URL as string;
}

/** The same server under its pooled spelling and other credentials: the first label of the host gains `-pooler`. */
function pooledSpellingOf(url: string): string {
  const parsed = new URL(url);
  const [first, ...rest] = parsed.hostname.split('.');
  parsed.hostname = [`${first}-pooler`, ...rest].join('.');
  parsed.username = 'someone_else';
  parsed.password = 'np_Other3';
  return parsed.toString();
}

const clean = ({
  password = KEEPER.password,
  productionUrl = ELSEWHERE,
  totpSecret = KEEPER.totpSecret,
  signInSecret = SIGN_IN_SECRET,
}: {
  password?: string;
  productionUrl?: string;
  totpSecret?: string;
  signInSecret?: string;
} = {}) =>
  clearSignInRows({
    databaseUrl: target(),
    productionUrl,
    signInSecret,
    keeper: { ...KEEPER, password, totpSecret },
  });

/** One row in every table the clean empties, a provider account carrying all three tokens, and two-factor on. */
async function seedSignInRows(): Promise<{ accountId: string }> {
  await sql`
    insert into sessions (token, user_id, expires_at, updated_at)
    values (${`testwort-session-${crypto.randomUUID()}`}, ${A.id}, now() + interval '7 days', now())
  `;
  await sql`
    insert into verifications (identifier, value, expires_at)
    values (${`testwort-link-${crypto.randomUUID()}`}, ${A.id}, now() + interval '1 day')
  `;
  await sql`
    insert into two_factors (user_id, secret, backup_codes)
    values (${A.id}, '$ba$1$testwort-secret', '$ba$1$testwort-codes')
  `;
  await insertPasskey(sql, A.id);
  await sql`
    insert into sign_in_failures (user_id, count) values (${B.id}, 3)
    on conflict (user_id) do update set count = 3
  `;
  await sql`
    insert into rate_limits (key, count, last_request)
    values (${`testwort-limit-${crypto.randomUUID()}`}, 1, ${Date.now()})
  `;
  await sql`update users set two_factor_enabled = true where id = ${A.id}`;
  const [{ id }] = await sql<{ id: string }[]>`
    insert into accounts (account_id, provider_id, user_id, access_token, refresh_token, id_token, scope, updated_at)
    values ('g-testwort-clean', 'google', ${A.id}, '$ba$1$testwort-access', '$ba$1$testwort-refresh',
            '$ba$1$testwort-id', 'openid email', now())
    returning id
  `;
  return { accountId: id };
}

async function countOf(table: string): Promise<number> {
  const [{ count }] = await sql<
    { count: number }[]
  >`select count(*)::int as count from ${sql(table)}`;
  return count;
}

async function countsOf(tables: readonly string[]): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const table of tables) counts[table] = await countOf(table);
  return counts;
}

async function keeperRows() {
  return await sql<
    { id: string; role: string; can_create_workspace: boolean; email_verified: boolean }[]
  >`
    select id, role, can_create_workspace, email_verified from users where email = ${KEEPER.email}
  `;
}

const signIn = (password: string, email = KEEPER.email) =>
  post(auth, '/sign-in/email', { email, password });

const COPY_PASSWORD = 'Testwort opens the copied door';
const FAKE_DOMAIN = '@staging.invalid';

/**
 * The addresses and passwords a copy of production carries: B and D sign in with a password, B has a change of address
 * under way and a former one awaiting its notice, C is unverified, one person is soft-deleted, and a coven invitation
 * and a signed-out sender's request each name an address.
 */
async function seedAddressesAndPasswords(): Promise<{
  deletedId: string;
  invitationId: string;
  requestId: string;
}> {
  // The database is cloned once per file, so an earlier clean has faked these addresses: each test starts from real ones.
  const fixtures = [A, B, C, D, E, F];
  await sql`
    update users set email = 'copied-' || id || '@copied-address.test'
    where email like ${`%${FAKE_DOMAIN}`} and id not in ${sql(fixtures.map(({ id }) => id))}
  `;
  for (const user of fixtures) {
    await sql`update users set email = ${user.email} where id = ${user.id}`;
  }
  await sql`
    update invitations set email = 'invitee-' || id || '@copied-address.test'
    where email like ${`%${FAKE_DOMAIN}`}
  `;
  await sql`
    update support_requests set sender_email = 'sender-' || id || '@copied-address.test'
    where sender_email like ${`%${FAKE_DOMAIN}`}
  `;
  for (const user of [B, D]) {
    await sql`delete from accounts where user_id = ${user.id} and provider_id = 'credential'`;
    await sql`
      insert into accounts (account_id, provider_id, user_id, password, updated_at)
      values (${user.id}, 'credential', ${user.id}, ${await hashPassword(COPY_PASSWORD)}, now())
    `;
  }
  await sql`
    update users set pending_email = 'b-next@copied-address.test', former_email = 'b-before@copied-address.test'
    where id = ${B.id}
  `;
  await sql`update users set email_verified = false where id = ${C.id}`;
  const deletedId = crypto.randomUUID();
  await sql`
    insert into users (id, name, email, email_verified, deleted_at, deleted_by, created_by, updated_by)
    values (${deletedId}, 'Testwort Departed', ${`departed-${deletedId}@copied-address.test`}, true, now(),
            ${deletedId}, ${deletedId}, ${deletedId})
  `;
  const [{ id: invitationId }] = await sql<{ id: string }[]>`
    insert into invitations (workspace_id, email, role, token_hash, created_by, updated_by)
    values (${demoCovenId}, 'invitee@copied-address.test', 'viewer', ${`testwort-hash-${crypto.randomUUID()}`},
            ${A.id}, ${A.id})
    returning id
  `;
  const requestId = await insertSupportRequest(sql, {
    createdBy: SIGNED_OUT_SENDER_ID,
    senderEmail: 'sender@copied-address.test',
  });
  return { deletedId, invitationId, requestId };
}

/** Every address and password hash the copy holds, for comparing before and after a refused or failed run. */
async function addressesAndPasswords() {
  return {
    users: await sql`select id, email, pending_email, former_email from users order by id`,
    invitations: await sql`select id, email from invitations order by id`,
    requests: await sql`select id, sender_email from support_requests order by id`,
    passwords: await sql`select id, password from accounts order by id`,
  };
}

async function credentialHashOf(userId: string): Promise<string> {
  const [{ password }] = await sql<{ password: string }[]>`
    select password from accounts where user_id = ${userId} and provider_id = 'credential'
  `;
  return password;
}

describe('clearing the sign-in rows', () => {
  it('empties every listed table, nulls the provider tokens and turns two-factor off, but for the test Keeper’s authenticator', async () => {
    const { accountId } = await seedSignInRows();

    // Preconditions: every listed table holds a row and A has two-factor on, so an empty table afterwards was emptied.
    for (const [table, count] of Object.entries(await countsOf(SIGN_IN_ROWS.emptied))) {
      expect(count, table).toBeGreaterThan(0);
    }
    const [before] = await sql`select two_factor_enabled from users where id = ${A.id}`;
    expect(before.two_factor_enabled).toBe(true);

    await clean();

    const [keeper] = await keeperRows();
    const left = await countsOf(SIGN_IN_ROWS.emptied);
    for (const [table, count] of Object.entries(left)) {
      if (table !== 'two_factors') expect(count, table).toBe(0);
    }
    const factors = await sql<{ user_id: string }[]>`select user_id from two_factors`;
    expect(factors.map(({ user_id }) => user_id)).toEqual([keeper.id]);
    const [tokens] = await sql`
      select access_token, refresh_token, id_token from accounts where id = ${accountId}
    `;
    expect(tokens).toEqual({ access_token: null, refresh_token: null, id_token: null });
    const enabled = await sql<{ id: string }[]>`select id from users where two_factor_enabled`;
    expect(enabled.map(({ id }) => id)).toEqual([keeper.id]);
  });

  it('keeps the people, the covens, the seats and what an account says besides its tokens', async () => {
    const { accountId } = await seedSignInRows();
    const before = await countsOf(['users', 'workspaces', 'workspace_members', 'accounts']);
    const [passwordBefore] = await sql`
      select count(*)::int as count from accounts where password is not null
    `;

    await clean();

    const after = await countsOf(['users', 'workspaces', 'workspace_members', 'accounts']);
    expect(after.workspaces).toBe(before.workspaces);
    // The test Keeper is the one person and account the clean adds, with a demo coven seat.
    expect(after.users).toBe(before.users + 1);
    expect(after.accounts).toBe(before.accounts + 1);
    expect(after.workspace_members).toBe(before.workspace_members + 1);
    const [a] = await sql`select id from users where id = ${A.id}`;
    expect(a).toEqual({ id: A.id });
    const [account] = await sql`
      select user_id, account_id, provider_id, scope from accounts where id = ${accountId}
    `;
    expect(account).toEqual({
      user_id: A.id,
      account_id: 'g-testwort-clean',
      provider_id: 'google',
      scope: 'openid email',
    });
    // Every account that held a password holds one still, and the Keeper's is the one added.
    const [passwordAfter] = await sql`
      select count(*)::int as count from accounts where password is not null
    `;
    expect(passwordAfter.count).toBe(passwordBefore.count + 1);
  });
});

describe('the addresses and passwords a copy holds', () => {
  it('gives every copied person but the test Keeper the address user-<id>@staging.invalid, verified or not as before', async () => {
    // A first run adds the Keeper, so the second meets a Keeper already in the copy and must leave its address alone.
    await clean();
    const { deletedId } = await seedAddressesAndPasswords();
    const before = await sql<{ id: string; email: string; email_verified: boolean }[]>`
      select id, email, email_verified from users order by id
    `;
    // Preconditions: every address is a real one, the soft-deleted person is among them, and both verified states occur.
    expect(before.filter(({ email }) => email.endsWith(FAKE_DOMAIN))).toEqual([]);
    expect(before.find(({ id }) => id === B.id)?.email).toBe(B.email);
    expect(before.map(({ id }) => id)).toContain(deletedId);
    expect(new Set(before.map(({ email_verified }) => email_verified))).toEqual(
      new Set([true, false]),
    );

    await clean();

    const after = await sql<{ id: string; email: string; email_verified: boolean }[]>`
      select id, email, email_verified from users order by id
    `;
    const [keeper] = await keeperRows();
    expect(keeper).toBeDefined();
    expect(
      after
        .filter(({ id }) => id !== keeper.id)
        .filter(({ id, email }) => email !== `user-${id}${FAKE_DOMAIN}`),
    ).toEqual([]);
    expect(after.map(({ id, email_verified }) => ({ id, email_verified }))).toEqual(
      before.map(({ id, email_verified }) => ({ id, email_verified })),
    );
    expect((await signIn(KEEPER.password)).status).toBe(200);
  });

  it('empties every pending and former address', async () => {
    await seedAddressesAndPasswords();
    const [{ held }] = await sql<{ held: number }[]>`
      select count(*)::int as held from users where pending_email is not null or former_email is not null
    `;
    // The precondition: B has a change under way and a former address awaiting its notice.
    expect(held).toBeGreaterThan(0);

    await clean();

    const [{ left }] = await sql<{ left: number }[]>`
      select count(*)::int as left from users where pending_email is not null or former_email is not null
    `;
    expect(left).toBe(0);
  });

  it('gives every invitation and every signed-out sender an address under staging.invalid', async () => {
    const { invitationId, requestId } = await seedAddressesAndPasswords();
    const invitationsBefore = await sql<{ id: string; email: string }[]>`
      select id, email from invitations where email is not null
    `;
    const requestsBefore = await sql<{ id: string; sender_email: string }[]>`
      select id, sender_email from support_requests where sender_email is not null
    `;
    // Preconditions: the seeded rows are among them, and none already holds an address under `.invalid`.
    expect(invitationsBefore.map(({ id }) => id)).toContain(invitationId);
    expect(requestsBefore.map(({ id }) => id)).toContain(requestId);
    expect(invitationsBefore.filter(({ email }) => email.endsWith('.invalid'))).toEqual([]);
    expect(requestsBefore.filter(({ sender_email }) => sender_email.endsWith('.invalid'))).toEqual(
      [],
    );

    await clean();

    const invitationsAfter = await sql<{ id: string; email: string }[]>`
      select id, email from invitations where id in ${sql(invitationsBefore.map(({ id }) => id))}
    `;
    const requestsAfter = await sql<{ id: string; sender_email: string }[]>`
      select id, sender_email from support_requests where id in ${sql(requestsBefore.map(({ id }) => id))}
    `;
    expect(invitationsAfter).toHaveLength(invitationsBefore.length);
    expect(requestsAfter).toHaveLength(requestsBefore.length);
    expect(invitationsAfter.filter(({ email }) => !email?.endsWith(FAKE_DOMAIN))).toEqual([]);
    expect(
      requestsAfter.filter(({ sender_email }) => !sender_email?.endsWith(FAKE_DOMAIN)),
    ).toEqual([]);
  });

  it('leaves no address the copy held anywhere but on the test Keeper', async () => {
    await seedAddressesAndPasswords();
    const held = async () => {
      const rows = await sql<{ address: string }[]>`
        select email as address from users where email <> ${KEEPER.email}
        union select pending_email from users where pending_email is not null
        union select former_email from users where former_email is not null
        union select email from invitations where email is not null
        union select sender_email from support_requests where sender_email is not null
      `;
      return rows.map(({ address }) => address);
    };
    const before = await held();
    // The precondition: the copy holds the seeded addresses, so an empty overlap below is not an empty search.
    expect(before).toEqual(
      expect.arrayContaining([
        B.email,
        'b-next@copied-address.test',
        'invitee@copied-address.test',
        'sender@copied-address.test',
      ]),
    );

    await clean();

    const after = new Set(await held());
    expect(before.filter((address) => after.has(address))).toEqual([]);
  });

  it('replaces every password but the test Keeper’s with a hash no password matches', async () => {
    await clean();
    await seedAddressesAndPasswords();
    const hashesBefore = new Map(
      (
        await sql<{ id: string; password: string }[]>`
          select id, password from accounts where password is not null
        `
      ).map(({ id, password }) => [id, password]),
    );
    // Preconditions: B and D's stored hashes match the password they were made from, and B signs in with it.
    for (const user of [B, D]) {
      expect(
        await verifyPassword({ hash: await credentialHashOf(user.id), password: COPY_PASSWORD }),
      ).toBe(true);
    }
    expect((await signIn(COPY_PASSWORD, B.email)).status).toBe(200);

    await clean();

    const [keeper] = await keeperRows();
    const copied = await sql<{ id: string; password: string }[]>`
      select id, password from accounts where password is not null and user_id <> ${keeper.id}
    `;
    // Every account that held a password before still holds one, B's and D's among them.
    const [keeperAccount] = await sql<{ id: string }[]>`
      select id from accounts where user_id = ${keeper.id} and provider_id = 'credential'
    `;
    expect(copied.map(({ id }) => id).sort()).toEqual(
      [...hashesBefore.keys()].filter((id) => id !== keeperAccount.id).sort(),
    );
    expect(copied.length).toBeGreaterThanOrEqual(2);
    for (const { id, password } of copied) {
      expect(password, id).not.toBe(hashesBefore.get(id));
      await expect(verifyPassword({ hash: password, password: COPY_PASSWORD }), id).resolves.toBe(
        false,
      );
    }
    expect((await signIn(COPY_PASSWORD, `user-${B.id}${FAKE_DOMAIN}`)).status).not.toBe(200);
    expect((await signIn(COPY_PASSWORD, B.email)).status).not.toBe(200);
    // The Keeper's password, the one exception, still signs in.
    expect((await signIn(KEEPER.password)).status).toBe(200);
  });

  it('adds no password to a person who signs in only through a provider', async () => {
    const { accountId } = await seedSignInRows();
    const credentialsOfA = async () =>
      await sql`select id from accounts where user_id = ${A.id} and provider_id = 'credential'`;
    // The precondition: A has a provider account and no password account.
    expect(await credentialsOfA()).toEqual([]);

    await clean();

    expect(await credentialsOfA()).toEqual([]);
    const [provider] = await sql`select password from accounts where id = ${accountId}`;
    expect(provider.password).toBeNull();
  });

  it('rolls every rewrite back when a step of the clean fails', async () => {
    await seedSignInRows();
    await seedAddressesAndPasswords();
    const before = await addressesAndPasswords();
    const sessionsBefore = await countOf('sessions');
    expect(sessionsBefore).toBeGreaterThan(0);
    // A step that fails mid-run: rewriting a sender's address raises.
    await sql`
      create function testwort_refuse_sender() returns trigger language plpgsql as
      $$ begin raise exception 'testwort refuses the sender rewrite'; end $$
    `;
    await sql`
      create trigger testwort_refuse_sender before update of sender_email on support_requests
      for each row execute function testwort_refuse_sender()
    `;
    try {
      await expect(clean()).rejects.toThrow();

      expect(await addressesAndPasswords()).toEqual(before);
      expect(await countOf('sessions')).toBe(sessionsBefore);
      expect(await keeperRows()).toEqual([]);
    } finally {
      await sql`drop trigger testwort_refuse_sender on support_requests`;
      await sql`drop function testwort_refuse_sender()`;
    }
  });
});

describe('refusing production', () => {
  it.each([
    ['its own address', (url: string) => url],
    ['its pooled spelling under other credentials', pooledSpellingOf],
  ])('refuses and changes nothing when production is %s', async (_name, production) => {
    await seedSignInRows();
    await seedAddressesAndPasswords();
    const before = await countsOf(SIGN_IN_ROWS.emptied);
    const held = await addressesAndPasswords();

    await expect(clean({ productionUrl: production(target()) })).rejects.toThrow(CleanRefused);

    expect(await countsOf(SIGN_IN_ROWS.emptied)).toEqual(before);
    expect(await addressesAndPasswords()).toEqual(held);
    expect(await keeperRows()).toEqual([]);
    // The precondition: the same call with production elsewhere clears this database and adds this Keeper.
    await clean();
    expect(await countOf('sessions')).toBe(0);
    expect(await keeperRows()).toHaveLength(1);
    const [b] = await sql`select email from users where id = ${B.id}`;
    expect(b.email).toBe(`user-${B.id}${FAKE_DOMAIN}`);
  });

  it.each([
    ['unset', undefined],
    ['empty', ''],
  ])('refuses and changes nothing when production is %s', async (_name, production) => {
    await seedSignInRows();
    const before = await countsOf(SIGN_IN_ROWS.emptied);

    await expect(
      clearSignInRows({
        databaseUrl: target(),
        productionUrl: production,
        signInSecret: SIGN_IN_SECRET,
        keeper: KEEPER,
      }),
    ).rejects.toThrow(CleanRefused);

    expect(await countsOf(SIGN_IN_ROWS.emptied)).toEqual(before);
    expect(await keeperRows()).toEqual([]);
    // The precondition: with production's address given, the same Keeper is added.
    await clean();
    expect(await keeperRows()).toHaveLength(1);
  });

  it('refuses an empty Keeper password and changes nothing', async () => {
    await seedSignInRows();
    const before = await countsOf(SIGN_IN_ROWS.emptied);

    await expect(clean({ password: '' })).rejects.toThrow(CleanRefused);

    expect(await countsOf(SIGN_IN_ROWS.emptied)).toEqual(before);
    expect(await keeperRows()).toEqual([]);
    // The precondition: with the password given, the same Keeper is added.
    await clean();
    expect(await keeperRows()).toHaveLength(1);
  });

  it('refuses and changes nothing when the database has no demo coven to seat the Keeper in', async () => {
    await seedSignInRows();
    await sql`update workspaces set demo = false where id = ${demoCovenId}`;
    try {
      // The precondition: no live demo coven is left.
      const [{ demos }] = await sql<{ demos: number }[]>`
        select count(*)::int as demos from workspaces where demo and deleted_at is null
      `;
      expect(demos).toBe(0);
      await seedAddressesAndPasswords();
      const before = await countsOf(SIGN_IN_ROWS.emptied);
      const held = await addressesAndPasswords();

      await expect(clean()).rejects.toThrow(CleanRefused);

      expect(await countsOf(SIGN_IN_ROWS.emptied)).toEqual(before);
      expect(await addressesAndPasswords()).toEqual(held);
      expect(await keeperRows()).toEqual([]);
    } finally {
      await sql`update workspaces set demo = true where id = ${demoCovenId}`;
    }
    // The precondition: with the demo coven back, the same call clears and adds the Keeper.
    await clean();
    expect(await countOf('sessions')).toBe(0);
    expect(await keeperRows()).toHaveLength(1);
  });
});

describe('the run the workflow makes', () => {
  // The variable names are the ones `.github/workflows/clear-sign-in-rows.yml` sets on its step.
  const environment = (production: string) => ({
    DATABASE_URL: target(),
    DATABASE_URL_PRODUCTION: production,
    TEST_KEEPER_EMAIL: KEEPER.email,
    TEST_KEEPER_PASSWORD: KEEPER.password,
    TEST_KEEPER_TOTP_SECRET: KEEPER.totpSecret,
    BETTER_AUTH_SECRET: SIGN_IN_SECRET,
  });

  it('seeds the Keeper’s authenticator from TEST_KEEPER_TOTP_SECRET under BETTER_AUTH_SECRET', async () => {
    await clearFromEnvironment(environment(ELSEWHERE));

    const { verify } = await signInWithCode(await totpCode(authenticator(TOTP_SECRET)));
    expect(verify.status, await verify.clone().text()).toBe(200);
  });

  it.each(['TEST_KEEPER_TOTP_SECRET', 'BETTER_AUTH_SECRET'] as const)(
    'refuses and changes nothing when %s is unset',
    async (name) => {
      await seedSignInRows();
      const before = await countsOf(SIGN_IN_ROWS.emptied);
      const { [name]: _unset, ...rest } = environment(ELSEWHERE);

      await expect(clearFromEnvironment(rest)).rejects.toThrow(CleanRefused);

      expect(await countsOf(SIGN_IN_ROWS.emptied)).toEqual(before);
      expect(await keeperRows()).toEqual([]);
      // The precondition: with the variable set, the same run adds the Keeper.
      await clearFromEnvironment(environment(ELSEWHERE));
      expect(await keeperRows()).toHaveLength(1);
    },
  );

  it('clears the database DATABASE_URL names when DATABASE_URL_PRODUCTION names another', async () => {
    await seedSignInRows();
    expect(await countOf('sessions')).toBeGreaterThan(0);

    await clearFromEnvironment(environment(ELSEWHERE));

    expect(await countOf('sessions')).toBe(0);
    expect(await keeperRows()).toHaveLength(1);
  });

  it('refuses when DATABASE_URL_PRODUCTION names the same database', async () => {
    await seedSignInRows();
    const before = await countOf('sessions');

    await expect(clearFromEnvironment(environment(pooledSpellingOf(target())))).rejects.toThrow(
      CleanRefused,
    );

    expect(await countOf('sessions')).toBe(before);
  });
});

describe('the test Keeper', () => {
  it('is a verified keeper whose password from the secret signs in, seated as steward of the demo coven', async () => {
    await clean();

    const [keeper] = await keeperRows();
    expect(keeper).toMatchObject({
      role: 'admin',
      can_create_workspace: true,
      email_verified: true,
    });
    const [seat] = await sql`
      select m.role from workspace_members m join workspaces w on w.id = m.workspace_id
      where w.demo and m.user_id = ${keeper.id} and m.deleted_at is null
    `;
    expect(seat?.role).toBe('owner');

    expect((await signIn(KEEPER.password)).status).toBe(200);
    // The precondition for the line above meaning anything: a wrong password is refused.
    expect((await signIn(ROTATED)).status).not.toBe(200);
  });

  it('is not duplicated by a second run, which takes the password the secret holds now', async () => {
    await clean();
    const [first] = await keeperRows();

    await clean({ password: ROTATED });

    const keepers = await keeperRows();
    expect(keepers).toHaveLength(1);
    expect(keepers[0].id).toBe(first.id);
    const [{ count }] = await sql<{ count: number }[]>`
      select count(*)::int as count from accounts
      where user_id = ${first.id} and provider_id = 'credential'
    `;
    expect(count).toBe(1);
    expect((await signIn(ROTATED)).status).toBe(200);
    expect((await signIn(KEEPER.password)).status).not.toBe(200);
  });
});

/** The Keeper's password step, then `code` at the two-factor step. `cookie` is the session the code earns. */
async function signInWithCode(code: string) {
  const password = await signIn(KEEPER.password);
  expect(password.status, await password.clone().text()).toBe(200);
  const body = (await password.json()) as { twoFactorRedirect?: boolean };
  const verify = await post(auth, '/two-factor/verify-totp', { code }, cookieHeader(password));
  return { body, verify, cookie: cookieHeader(verify) };
}

async function factorsOf(userId: string): Promise<number> {
  const [{ count }] = await sql<{ count: number }[]>`
    select count(*)::int as count from two_factors where user_id = ${userId}
  `;
  return count;
}

describe('the test Keeper’s authenticator', () => {
  it('is the copy’s one two-factor row, and a code from the key completes the Keeper’s sign-in as a keeper', async () => {
    await seedSignInRows();
    // Preconditions: a copied person holds a two-factor row, and the Keeper is not yet in the copy.
    expect(await factorsOf(A.id)).toBe(1);
    expect(await keeperRows()).toEqual([]);

    await clean();

    const [keeper] = await keeperRows();
    const rows = await sql<{ user_id: string; secret: string }[]>`
      select user_id, secret from two_factors
    `;
    expect(rows.map(({ user_id }) => user_id)).toEqual([keeper.id]);
    expect(rows[0].secret).not.toContain(TOTP_SECRET);
    const [{ two_factor_enabled }] = await sql`
      select two_factor_enabled from users where id = ${keeper.id}
    `;
    expect(two_factor_enabled).toBe(true);

    // A code from another key is refused, so the code below is accepted for the key it was made from.
    const wrong = await signInWithCode(await wrongTotpCode(authenticator(TOTP_SECRET)));
    expect(wrong.body).toMatchObject({ twoFactorRedirect: true });
    expect(wrong.verify.status).not.toBe(200);

    const { body, verify, cookie } = await signInWithCode(
      await totpCode(authenticator(TOTP_SECRET)),
    );
    expect(body).toMatchObject({ twoFactorRedirect: true });
    expect(verify.status, await verify.clone().text()).toBe(200);
    const session = await requestSession.sessionFromHeaders(new Headers({ cookie }));
    expect(session).toMatchObject({ userId: keeper.id, role: 'admin' });
    expect(session?.awaitingSecondFactor).toBeUndefined();

    // The precondition for `admin` meaning anything: with two-factor off, the same Keeper reads as a user.
    await sql`update users set two_factor_enabled = false where id = ${keeper.id}`;
    const unguarded = await signIn(KEEPER.password);
    expect(unguarded.status).toBe(200);
    expect(
      await requestSession.sessionFromHeaders(new Headers({ cookie: cookieHeader(unguarded) })),
    ).toMatchObject({ role: 'user', awaitingSecondFactor: 'admin' });
  });

  it('is not duplicated by a second run, which takes the key the secret holds now', async () => {
    await clean();
    const [keeper] = await keeperRows();
    expect(await factorsOf(keeper.id)).toBe(1);

    await clean({ totpSecret: ROTATED_TOTP_SECRET });

    expect(await factorsOf(keeper.id)).toBe(1);
    expect(await countOf('two_factors')).toBe(1);
    const { verify } = await signInWithCode(await totpCode(authenticator(ROTATED_TOTP_SECRET)));
    expect(verify.status, await verify.clone().text()).toBe(200);
  });

  it.each([
    ['the authenticator key is empty', { totpSecret: '' }],
    ['the sign-in secret is empty', { signInSecret: '' }],
  ])('refuses and changes nothing when %s', async (_name, missing) => {
    await seedSignInRows();
    await seedAddressesAndPasswords();
    const before = await countsOf(SIGN_IN_ROWS.emptied);
    const held = await addressesAndPasswords();

    await expect(clean(missing)).rejects.toThrow(CleanRefused);

    expect(await countsOf(SIGN_IN_ROWS.emptied)).toEqual(before);
    expect(await addressesAndPasswords()).toEqual(held);
    expect(await keeperRows()).toEqual([]);
    // The precondition: with both given, the same call adds the Keeper and their authenticator.
    await clean();
    const [keeper] = await keeperRows();
    expect(await factorsOf(keeper.id)).toBe(1);
  });

  it('prints neither the key nor the sign-in secret', async () => {
    const printed: string[] = [];
    const record = (...parts: unknown[]) => {
      printed.push(parts.map(String).join(' '));
    };
    const log = vi.spyOn(console, 'log').mockImplementation(record);
    const error = vi.spyOn(console, 'error').mockImplementation(record);
    try {
      await clean();
    } finally {
      log.mockRestore();
      error.mockRestore();
    }

    // The precondition: the clean printed its counts, the authenticator row it added among them.
    expect(printed).toContain('after two_factors: 1');
    expect(
      printed.filter((line) => line.includes(TOTP_SECRET) || line.includes(SIGN_IN_SECRET)),
    ).toEqual([]);
  });
});
