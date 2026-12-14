/**
 * Clears the sign-in rows from a database copy (staging, or a hotfix preview) and adds one test Keeper, so a copy of
 * production's data holds no session, token or secret to forge or misread (claude-docs/design-decisions/data.md,
 * "Clearing the sign-in rows from a database copy"). The addresses and the Keeper's secrets arrive in the environment,
 * never on the command line; nothing printed carries a value, only counts.
 */

import { randomBytes, randomUUID } from 'node:crypto';

import { base32 } from '@better-auth/utils/base32';
import { hashPassword, symmetricEncrypt } from 'better-auth/crypto';
import postgres from 'postgres';

import { withoutClientOnlyParams } from '../src/db/connection-url.ts';
import type { ClearSignInRowsOptions, SignInRows } from './types.ts';

export const SIGN_IN_ROWS: SignInRows = {
  emptied: [
    'sessions',
    'verifications',
    'two_factors',
    'passkeys',
    'sign_in_failures',
    'rate_limits',
  ],
  nulled: [
    { table: 'accounts', column: 'access_token' },
    { table: 'accounts', column: 'refresh_token' },
    { table: 'accounts', column: 'id_token' },
    { table: 'users', column: 'pending_email' },
    { table: 'users', column: 'former_email' },
  ],
  // The test Keeper's authenticator is added after this reset, so theirs is the one row left.
  reset: [{ table: 'users', column: 'two_factor_enabled', value: false }],
  replaced: [
    { table: 'users', column: 'email' },
    { table: 'invitations', column: 'email' },
    { table: 'support_requests', column: 'sender_email' },
    { table: 'accounts', column: 'password' },
  ],
  kept: [],
};

/** The domain no mail server serves, so a copied address can never receive mail. */
const FAKE_DOMAIN = 'staging.invalid';

/**
 * How each replaced column is rewritten, keyed `table.column`. Every row but the test Keeper's is rewritten; a column
 * named in `SIGN_IN_ROWS.replaced` with no case here fails the clean before it changes anything.
 */
const REWRITES: Record<string, (tx: postgres.Sql, keeperId: string) => Promise<void>> = {
  'users.email': async (tx, keeperId) => {
    await tx`
      update users set email = 'user-' || id || ${`@${FAKE_DOMAIN}`} where id <> ${keeperId}
    `;
  },
  'invitations.email': async (tx) => {
    await tx`
      update invitations set email = 'invitation-' || id || ${`@${FAKE_DOMAIN}`} where email is not null
    `;
  },
  'support_requests.sender_email': async (tx) => {
    await tx`
      update support_requests set sender_email = 'request-' || id || ${`@${FAKE_DOMAIN}`}
      where sender_email is not null
    `;
  },
  // A hash of a secret nobody is told: no password matches it, so the copied person cannot sign in by password.
  'accounts.password': async (tx, keeperId) => {
    const rows = await tx<{ id: string }[]>`
      select id from accounts where password is not null and user_id <> ${keeperId}
    `;
    for (const { id } of rows) {
      const hash = await hashPassword(randomBytes(32).toString('hex'));
      await tx`update accounts set password = ${hash} where id = ${id}`;
    }
  },
};

/**
 * The text Better Auth stores for the key: it reads the stored string's UTF-8 bytes as the key, and an app shows those
 * bytes as base32, so the key must decode to valid UTF-8 text.
 */
function keyText(totpSecret: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(base32.decode(totpSecret.trim()));
  } catch {
    throw new CleanRefused(
      'The test Keeper’s authenticator key is not base32 text. Nothing was changed.',
    );
  }
}

export class CleanRefused extends Error {
  override name = 'CleanRefused';
}

/** The Neon endpoint id of an address: the first label of its host, lower-cased, without `-pooler`, as migrate.yml reads one. */
function endpointOf(address: string | undefined): string | undefined {
  if (!address) return undefined;
  try {
    const first = new URL(address).hostname
      .split('.')[0]
      .toLowerCase()
      .replace(/-pooler$/, '');
    return first === '' ? undefined : first;
  } catch {
    return undefined;
  }
}

export function assertNotProduction(target: string, production: string | undefined): void {
  const productionEndpoint = endpointOf(production);
  if (!productionEndpoint) {
    throw new CleanRefused(
      'Production’s address is unset or unreadable, so the target cannot be compared with it. Nothing was changed.',
    );
  }
  const targetEndpoint = endpointOf(target);
  if (!targetEndpoint) {
    throw new CleanRefused('The target address cannot be read. Nothing was changed.');
  }
  if (targetEndpoint === productionEndpoint) {
    throw new CleanRefused('The target address is production’s endpoint. Nothing was changed.');
  }
}

async function countRows(sql: postgres.Sql, table: string): Promise<number> {
  const [{ count }] = await sql<{ count: number }[]>`
    select count(*)::int as count from ${sql(table)}
  `;
  return count;
}

async function printCounts(sql: postgres.Sql, label: string): Promise<void> {
  const tables = [...SIGN_IN_ROWS.emptied, 'accounts', 'users'];
  for (const table of tables) {
    console.log(`${label} ${table}: ${await countRows(sql, table)}`);
  }
}

async function upsertKeeper(
  sql: postgres.Sql,
  keeper: ClearSignInRowsOptions['keeper'],
  passwordHash: string,
): Promise<string> {
  const email = keeper.email.trim().toLowerCase();
  const [existing] = await sql<{ id: string }[]>`
    select id from users where email = ${email} and deleted_at is null
  `;
  const id = existing?.id ?? randomUUID();

  // The privilege trigger refuses a role or flag change with no declared route.
  await sql`select set_config('app.privilege_route', 'manual', true)`;
  await sql`select set_config('app.current_user_id', ${id}, true)`;

  if (existing) {
    await sql`
      update users set role = 'admin', can_create_workspace = true, email_verified = true,
        updated_by = ${id}
      where id = ${id}
    `;
  } else {
    await sql`
      insert into users (id, name, email, email_verified, role, can_create_workspace, created_by, updated_by)
      values (${id}, 'Test Keeper', ${email}, true, 'admin', true, ${id}, ${id})
    `;
  }

  const [account] = await sql<{ id: string }[]>`
    select id from accounts where user_id = ${id} and provider_id = 'credential'
  `;
  if (account) {
    await sql`
      update accounts set password = ${passwordHash}, updated_at = now() where id = ${account.id}
    `;
  } else {
    await sql`
      insert into accounts (account_id, provider_id, user_id, password, updated_at)
      values (${id}, 'credential', ${id}, ${passwordHash}, now())
    `;
  }

  return id;
}

async function seedAuthenticator(
  sql: postgres.Sql,
  userId: string,
  keyText: string,
  signInSecret: string,
): Promise<void> {
  // The envelope Better Auth reads: the current secret as version 1, as a copy that is not mid-rotation holds it.
  const key = { keys: new Map([[1, signInSecret]]), currentVersion: 1, legacySecret: signInSecret };
  const secret = await symmetricEncrypt({ key, data: keyText });
  const backupCodes = await symmetricEncrypt({ key, data: '[]' });
  await sql`delete from two_factors where user_id = ${userId}`;
  await sql`
    insert into two_factors (secret, backup_codes, user_id, verified)
    values (${secret}, ${backupCodes}, ${userId}, true)
  `;
  await sql`update users set two_factor_enabled = true where id = ${userId}`;
}

async function seatKeeper(sql: postgres.Sql, id: string): Promise<void> {
  const [demo] = await sql<{ id: string }[]>`
    select id from workspaces where demo and deleted_at is null
  `;
  if (!demo) throw new CleanRefused('The database has no demo coven to seat the test Keeper in.');
  await sql`
    insert into workspace_members (workspace_id, user_id, role, created_by, updated_by)
    values (${demo.id}, ${id}, 'owner', ${id}, ${id})
    on conflict (workspace_id, user_id) do update
      set role = 'owner', deleted_at = null, deleted_by = null, updated_by = ${id}
  `;
}

export async function clearSignInRows(options: ClearSignInRowsOptions): Promise<void> {
  const { databaseUrl, productionUrl, keeper, signInSecret } = options;
  assertNotProduction(databaseUrl, productionUrl);
  if (!keeper.email.trim() || !keeper.password) {
    throw new CleanRefused('The test Keeper’s email and password are both required.');
  }
  if (!keeper.totpSecret.trim() || !signInSecret) {
    throw new CleanRefused(
      'The test Keeper’s authenticator key and the copy’s sign-in secret are both required.',
    );
  }
  const authenticatorKey = keyText(keeper.totpSecret);
  const passwordHash = await hashPassword(keeper.password);

  const sql = postgres(withoutClientOnlyParams(databaseUrl), {
    max: 1,
    connect_timeout: 10,
    idle_timeout: 1,
    prepare: false,
    onnotice: () => {},
  });
  try {
    await printCounts(sql, 'before');
    await sql.begin(async (tx) => {
      for (const table of SIGN_IN_ROWS.emptied) await tx`delete from ${tx(table)}`;
      for (const { table, column } of SIGN_IN_ROWS.nulled) {
        await tx`update ${tx(table)} set ${tx(column)} = null where ${tx(column)} is not null`;
      }
      for (const { table, column, value } of SIGN_IN_ROWS.reset) {
        await tx`update ${tx(table)} set ${tx(column)} = ${value} where ${tx(column)} is distinct from ${value}`;
      }
      const unclear = SIGN_IN_ROWS.replaced
        .map(({ table, column }) => `${table}.${column}`)
        .filter((key) => !REWRITES[key]);
      if (unclear.length > 0)
        throw new CleanRefused(`No rewrite is written for ${unclear.join(', ')}.`);
      const txSql = tx as unknown as postgres.Sql;
      const keeperId = await upsertKeeper(txSql, keeper, passwordHash);
      for (const { table, column } of SIGN_IN_ROWS.replaced)
        await REWRITES[`${table}.${column}`](txSql, keeperId);
      await seedAuthenticator(txSql, keeperId, authenticatorKey, signInSecret);
      await seatKeeper(txSql, keeperId);
    });
    await printCounts(sql, 'after');
  } finally {
    try {
      await sql.end({ timeout: 5 });
    } catch {
      /* the connection never opened */
    }
  }
}

export async function clearFromEnvironment(
  env: Readonly<Record<string, string | undefined>>,
): Promise<void> {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new CleanRefused('DATABASE_URL is not set. Nothing was changed.');
  await clearSignInRows({
    databaseUrl,
    productionUrl: env.DATABASE_URL_PRODUCTION,
    signInSecret: env.BETTER_AUTH_SECRET ?? '',
    keeper: {
      email: env.TEST_KEEPER_EMAIL ?? '',
      password: env.TEST_KEEPER_PASSWORD ?? '',
      totpSecret: env.TEST_KEEPER_TOTP_SECRET ?? '',
    },
  });
}

if (import.meta.main) {
  try {
    await clearFromEnvironment(process.env);
  } catch (error) {
    // Only the error's name and code: a driver's message can quote the address.
    const { name = 'Error', code = 'no code' } = error as { name?: string; code?: string };
    console.error(
      `::error::${error instanceof CleanRefused ? error.message : `The clean failed (${name}, ${code}). A failure before the "after" counts printed rolled back every change.`}`,
    );
    process.exit(1);
  }
}
