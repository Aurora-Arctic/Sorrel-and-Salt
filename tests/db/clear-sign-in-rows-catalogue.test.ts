import { describe, expect, it } from 'vitest';
import type postgres from 'postgres';

import { SIGN_IN_ROWS } from '../../scripts/clear-sign-in-rows';
import { useTestDatabase } from '../support/db/database';

// The sweep guard for the clean's list (CLAUDE.md, "The sweep-task rule"): a table or column added later that holds a
// session, token or secret fails here until the list names it. The rule reads names, as the schema states no meaning:
// - a table whose name says it holds sign-in state is emptied whole;
// - a column whose name ends in a token, a secret, a password, backup codes or a public key is covered by its table being
//   emptied, by being nulled or replaced, or by a kept entry that says why. A `_hash` column (a token's hash) cannot be turned back
//   into the token, and a `_key` column is a counter's key, so neither matches.
const SIGN_IN_TABLE =
  /session|verification|two_factor|passkey|sign_in|rate_limit|token|secret|credential/;
const SIGN_IN_COLUMN = /(^|_)(token|secret|password|backup_codes|public_key)$/;
// A column named `email` or ending `_email` holds an address, which a copy must not carry.
const EMAIL_COLUMN = /^(email|\w+_email)$/;

let sql: postgres.Sql;

useTestDatabase((client) => {
  sql = client;
});

async function tables(): Promise<string[]> {
  const rows = await sql<{ table_name: string }[]>`
    select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name
  `;
  return rows.map((row) => row.table_name);
}

async function columns(): Promise<string[]> {
  const rows = await sql<{ name: string }[]>`
    select c.table_name || '.' || c.column_name as name
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
    order by name
  `;
  return rows.map((row) => row.name);
}

const named = (entries: readonly { table: string; column: string }[]) =>
  entries.map(({ table, column }) => `${table}.${column}`);

describe('the list the clean reads', () => {
  it('names the six tables, the nulled columns, the two-factor flag and the replaced columns', () => {
    expect([...SIGN_IN_ROWS.emptied].sort()).toEqual([
      'passkeys',
      'rate_limits',
      'sessions',
      'sign_in_failures',
      'two_factors',
      'verifications',
    ]);
    expect(named(SIGN_IN_ROWS.nulled).sort()).toEqual([
      'accounts.access_token',
      'accounts.id_token',
      'accounts.refresh_token',
      'users.former_email',
      'users.pending_email',
    ]);
    expect(named(SIGN_IN_ROWS.replaced).sort()).toEqual([
      'accounts.password',
      'invitations.email',
      'support_requests.sender_email',
      'users.email',
    ]);
    expect(SIGN_IN_ROWS.reset).toEqual([
      { table: 'users', column: 'two_factor_enabled', value: false },
    ]);
  });

  it('names only tables and columns the database has', async () => {
    const present = new Set([...(await tables()), ...(await columns())]);
    const listed = [
      ...SIGN_IN_ROWS.emptied,
      ...named(SIGN_IN_ROWS.nulled),
      ...named(SIGN_IN_ROWS.reset),
      ...named(SIGN_IN_ROWS.replaced),
      ...named(SIGN_IN_ROWS.kept),
    ];

    expect(listed.filter((name) => !present.has(name))).toEqual([]);
  });

  it('empties every table whose name says it holds sign-in state', async () => {
    const holders = (await tables()).filter((table) => SIGN_IN_TABLE.test(table));
    // The precondition: the rule finds the tables it was written for, so an empty answer below is not an empty search.
    expect(holders).toEqual(expect.arrayContaining(['sessions', 'two_factors', 'passkeys']));

    expect(holders.filter((table) => !SIGN_IN_ROWS.emptied.includes(table))).toEqual([]);
  });

  it('covers every column that holds a token, a secret or a password', async () => {
    const holders = (await columns()).filter((name) => SIGN_IN_COLUMN.test(name.split('.')[1]));
    expect(holders).toEqual(
      expect.arrayContaining(['sessions.token', 'accounts.access_token', 'two_factors.secret']),
    );

    const covered = new Set([
      ...named(SIGN_IN_ROWS.nulled),
      ...named(SIGN_IN_ROWS.replaced),
      ...named(SIGN_IN_ROWS.kept),
    ]);
    const uncovered = holders.filter(
      (name) => !SIGN_IN_ROWS.emptied.includes(name.split('.')[0]) && !covered.has(name),
    );

    expect(uncovered).toEqual([]);
  });

  it('covers every column that holds an address', async () => {
    const holders = (await columns()).filter((name) => EMAIL_COLUMN.test(name.split('.')[1]));
    // The precondition: the rule finds the four address columns it was written for, so an empty answer below is not an
    // empty search.
    expect(holders).toEqual(
      expect.arrayContaining([
        'users.email',
        'users.pending_email',
        'users.former_email',
        'invitations.email',
        'support_requests.sender_email',
      ]),
    );

    const covered = new Set([
      ...named(SIGN_IN_ROWS.nulled),
      ...named(SIGN_IN_ROWS.replaced),
      ...named(SIGN_IN_ROWS.kept),
    ]);
    const uncovered = holders.filter(
      (name) => !SIGN_IN_ROWS.emptied.includes(name.split('.')[0]) && !covered.has(name),
    );

    expect(uncovered).toEqual([]);
  });

  it('keeps no password hash, and says why it keeps anything it does', () => {
    expect(named(SIGN_IN_ROWS.kept)).not.toContain('accounts.password');
    for (const entry of SIGN_IN_ROWS.kept) expect(entry.reason.trim()).not.toBe('');
  });
});
