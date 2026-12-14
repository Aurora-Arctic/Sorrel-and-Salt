import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import postgres from 'postgres';
import { setupServer } from 'msw/node';

import {
  CleanRefused,
  SIGN_IN_ROWS,
  clearFromEnvironment,
  clearSignInRows,
} from '../../scripts/clear-sign-in-rows';
import { A, B } from '../support/as-user';
import { importAuth } from '../support/auth-module';
import { useTestDatabase } from '../support/db/database';
import { insertPasskey } from '../support/db/insert-passkey';
import { insertWorkspace } from '../support/db/insert-workspace';
import { PROVIDER_CREDENTIALS } from '../support/oauth';
import { post, pwnedRange } from '../support/password';
import type { AuthInstance } from '../support/types';

// The clean that empties a database copy's sign-in rows and adds a test Keeper (claude-docs/design-decisions/auth.md,
// "The sign-in secret and the data copies in staging and hotfix previews"). The test database stands in for the copy.

vi.mock('@/lib/mail', () => import('../support/mail'));
vi.stubEnv('MAIL_TRANSPORT', '');

const PASSWORD = 'Testwort keeps the staging gate';
const ROTATED = 'Testwort guards the second gate';

// The database is cloned once per file, so each test names a Keeper of its own and no earlier clean's Keeper is in
// its counts.
let keeperNumber = 0;
let KEEPER = { email: '', password: PASSWORD };
beforeEach(() => {
  keeperNumber += 1;
  KEEPER = { email: `test-keeper-${keeperNumber}@clear-sign-in-rows.test`, password: PASSWORD };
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
beforeAll(async () => {
  auth = await importAuth(PROVIDER_CREDENTIALS);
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

const clean = (password = KEEPER.password, productionUrl = ELSEWHERE) =>
  clearSignInRows({ databaseUrl: target(), productionUrl, keeper: { ...KEEPER, password } });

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

const signIn = (password: string) =>
  post(auth, '/sign-in/email', { email: KEEPER.email, password });

describe('clearing the sign-in rows', () => {
  it('empties every listed table, nulls the provider tokens and turns two-factor off', async () => {
    const { accountId } = await seedSignInRows();

    // Preconditions: every listed table holds a row and A has two-factor on, so an empty table afterwards was emptied.
    for (const [table, count] of Object.entries(await countsOf(SIGN_IN_ROWS.emptied))) {
      expect(count, table).toBeGreaterThan(0);
    }
    const [before] = await sql`select two_factor_enabled from users where id = ${A.id}`;
    expect(before.two_factor_enabled).toBe(true);

    await clean();

    for (const [table, count] of Object.entries(await countsOf(SIGN_IN_ROWS.emptied))) {
      expect(count, table).toBe(0);
    }
    const [tokens] = await sql`
      select access_token, refresh_token, id_token from accounts where id = ${accountId}
    `;
    expect(tokens).toEqual({ access_token: null, refresh_token: null, id_token: null });
    const [{ enabled }] = await sql<{ enabled: number }[]>`
      select count(*)::int as enabled from users where two_factor_enabled
    `;
    expect(enabled).toBe(0);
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
    const [a] = await sql`select id, email from users where id = ${A.id}`;
    expect(a).toEqual({ id: A.id, email: A.email });
    const [account] = await sql`
      select user_id, account_id, provider_id, scope from accounts where id = ${accountId}
    `;
    expect(account).toEqual({
      user_id: A.id,
      account_id: 'g-testwort-clean',
      provider_id: 'google',
      scope: 'openid email',
    });
    // A password is a one-way hash and stays; the Keeper's is the one added.
    const [passwordAfter] = await sql`
      select count(*)::int as count from accounts where password is not null
    `;
    expect(passwordAfter.count).toBe(passwordBefore.count + 1);
  });
});

describe('refusing production', () => {
  it.each([
    ['its own address', (url: string) => url],
    ['its pooled spelling under other credentials', pooledSpellingOf],
  ])('refuses and changes nothing when production is %s', async (_name, production) => {
    await seedSignInRows();
    const before = await countsOf(SIGN_IN_ROWS.emptied);

    await expect(clean(KEEPER.password, production(target()))).rejects.toThrow(CleanRefused);

    expect(await countsOf(SIGN_IN_ROWS.emptied)).toEqual(before);
    expect(await keeperRows()).toEqual([]);
    // The precondition: the same call with production elsewhere clears this database and adds this Keeper.
    await clean();
    expect(await countOf('sessions')).toBe(0);
    expect(await keeperRows()).toHaveLength(1);
  });

  it.each([
    ['unset', undefined],
    ['empty', ''],
  ])('refuses and changes nothing when production is %s', async (_name, production) => {
    await seedSignInRows();
    const before = await countsOf(SIGN_IN_ROWS.emptied);

    await expect(
      clearSignInRows({ databaseUrl: target(), productionUrl: production, keeper: KEEPER }),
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

    await expect(clean('')).rejects.toThrow(CleanRefused);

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
      const before = await countsOf(SIGN_IN_ROWS.emptied);

      await expect(clean()).rejects.toThrow(CleanRefused);

      expect(await countsOf(SIGN_IN_ROWS.emptied)).toEqual(before);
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
  });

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

    await clean(ROTATED);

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
