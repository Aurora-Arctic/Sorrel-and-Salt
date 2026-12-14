import { randomUUID } from 'node:crypto';

import { base32 } from '@better-auth/utils/base32';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import postgres from 'postgres';

import { clearSignInRows } from '../../scripts/clear-sign-in-rows';
import { findTestKeeper } from '../../scripts/find-test-keeper';
import { useTestDatabase } from '../support/db/database';
import { insertWorkspace } from '../support/db/insert-workspace';
import { asManualFix } from '../support/db/privileges';

// The lookup behind deploy.yml's check of staging's copy: a live `users` row for the test Keeper's address means a
// whole clean ran, since the clean adds it in its one transaction and production never holds it. The test database
// stands in for the copy; it holds the fixture people, as a copy of production holds real ones.

// `.invalid` never resolves: production's address is compared, never dialled.
const ELSEWHERE =
  'postgresql://main_owner:np_Main5@ep-testwort-main-a1b2c3-pooler.us-east-2.aws.neon.invalid/neondb';

let sql: ReturnType<typeof postgres>;

useTestDatabase((client) => {
  sql = client;
});

// The database is cloned once per file, so each test names a Keeper of its own.
let keeperNumber = 0;
let EMAIL = '';
beforeEach(() => {
  keeperNumber += 1;
  EMAIL = `test-keeper-${keeperNumber}@find-test-keeper.test`;
});

const find = (email = EMAIL) =>
  findTestKeeper({
    databaseUrl: process.env.DATABASE_URL as string,
    productionUrl: ELSEWHERE,
    email,
  });

async function insertKeeperRow(email: string): Promise<string> {
  const id = randomUUID();
  await asManualFix(sql, async (tx) => {
    await tx`
      insert into users (id, name, email, email_verified, role, can_create_workspace, created_by, updated_by)
      values (${id}, 'Testwort Keeper', ${email}, true, 'admin', true, ${id}, ${id})
    `;
  });
  return id;
}

async function rowsFor(email: string) {
  return await sql<
    { deleted_at: Date | null }[]
  >`select deleted_at from users where email = ${email}`;
}

describe('findTestKeeper against a database', () => {
  it('finds none on a copy that holds people but no Keeper', async () => {
    const [{ people }] = await sql<{ people: number }[]>`
      select count(*)::int as people from users where deleted_at is null
    `;
    // Preconditions: the copy is not empty, and no row of any state carries the Keeper's address.
    expect(people).toBeGreaterThan(0);
    expect(await rowsFor(EMAIL)).toEqual([]);

    expect(await find()).toBe(false);
  });

  it('finds the Keeper’s live row', async () => {
    await insertKeeperRow(EMAIL);
    expect(await rowsFor(EMAIL)).toEqual([{ deleted_at: null }]);

    expect(await find()).toBe(true);
  });

  it('finds the Keeper when the address it is given differs only in case and surrounding space', async () => {
    await insertKeeperRow(EMAIL);
    expect(await rowsFor(EMAIL)).toHaveLength(1);

    expect(await find(`  ${EMAIL.toUpperCase()} `)).toBe(true);
  });

  it('ignores a soft-deleted Keeper', async () => {
    const id = await insertKeeperRow(EMAIL);
    await sql`update users set deleted_at = now(), deleted_by = ${id} where id = ${id}`;
    // Precondition: the row is still there, only marked deleted, so the lookup's filter is what hides it.
    const rows = await rowsFor(EMAIL);
    expect(rows).toHaveLength(1);
    expect(rows[0].deleted_at).not.toBeNull();

    expect(await find()).toBe(false);
  });

  it('ignores another person’s row', async () => {
    await insertKeeperRow(`someone-else-${keeperNumber}@find-test-keeper.test`);
    expect(await rowsFor(EMAIL)).toEqual([]);

    expect(await find()).toBe(false);
  });

  describe('after the clean', () => {
    // The template seeds no demo coven, and the clean seats its Keeper in one.
    beforeAll(async () => {
      await insertWorkspace(sql, 'Testwort Demo Coven', [], { demo: true });
    });

    it('finds the Keeper the clean adds, which it did not find before', async () => {
      expect(await find()).toBe(false);

      await clearSignInRows({
        databaseUrl: process.env.DATABASE_URL as string,
        productionUrl: ELSEWHERE,
        signInSecret: 'testwort-copy-sign-in-secret-0123456789abcdef0123456789',
        keeper: {
          email: EMAIL,
          password: 'Testwort keeps the staging gate',
          totpSecret: base32.encode('Testwort keeper key!', { padding: false }),
        },
      });

      expect(await find()).toBe(true);
    });
  });
});
