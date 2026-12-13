import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { BOOTSTRAP_USER_ID } from '@/db/bootstrap';
import { loadHelpArticles, seedHelp } from '@/db/seed/help';
import { useTestDatabase } from '../../support/db/database';
import { fromRoot } from '../../support/paths';
import { E } from '../../support/as-user';
import type { HelpStamps } from './types';

// Tests `0149`, which restamps the help rows `0148` named past `set_updated_at()`'s no-op rule. A row stamped
// `created_by` bootstrap and `updated_by` a keeper changes only `updated_by` under the restamp, which the trigger
// reverts unless `app.touch_row` is on. Statements run in one transaction, as drizzle's migrator runs them.

const FIX = fromRoot('src/db/migrations/0149_help-rows-touch-row.sql');
const BROKEN = fromRoot('src/db/migrations/0148_help-rows-back-to-the-seed.sql');

const EDITED = 'article/grimoire/build-a-spell';
const DELETED = 'article/grimoire/duplicate-a-spell';
const STALE = { title: 'Testwort Stale Title', body: 'Testwort stale body a keeper saved.' };

let sql: ReturnType<typeof postgres>;
useTestDatabase((client) => {
  sql = client;
});

let db: ReturnType<typeof drizzle>;
beforeAll(() => {
  db = drizzle(sql);
});

beforeEach(async () => {
  await sql`truncate help_articles cascade`;
  await seedHelp(db);
});

// Read on each run rather than at import, so every case reaches its preconditions before the migration is looked for.
const migration = (file: string) => readFileSync(file, 'utf8');

const statements = (file: string) =>
  migration(file)
    .split('--> statement-breakpoint')
    .map((statement) => statement.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);

/** Runs a migration's statements in one transaction and returns `app.touch_row` as that transaction leaves it. */
async function run(file: string): Promise<string | null> {
  return sql.begin(async (tx) => {
    for (const statement of statements(file)) await tx.unsafe(statement);
    const [{ setting }] = await tx<{ setting: string | null }[]>`
      select current_setting('app.touch_row', true) as setting`;
    return setting;
  });
}

/** Every quoted key inside a migration's `seed_key in (...)` list. */
function namedKeys(file: string): string[] {
  const list = /seed_key\s+in\s*\(([^)]*)\)/i.exec(migration(file));
  if (!list) throw new Error('the migration names no seed_key list');
  return [...list[1].matchAll(/'([^']*)'/g)].map((match) => match[1]);
}

async function rowOf(seedKey: string): Promise<HelpStamps> {
  const [row] = await sql<HelpStamps[]>`
    select title, body, created_by, updated_by, deleted_at::text as deleted_at, deleted_by
    from help_articles where seed_key = ${seedKey}`;
  if (!row) throw new Error(`no row has seed_key ${seedKey}`);
  return row;
}

function listed(seedKey: string) {
  const entry = loadHelpArticles().find((candidate) => candidate.seedKey === seedKey);
  if (!entry) throw new Error(`the help list has no entry ${seedKey}`);
  return entry;
}

/** The staging shape: the seed created the row, then a keeper (E) overwrote its text, so only `updated_by` is theirs. */
async function keeperEdit(seedKey: string): Promise<void> {
  await sql`
    update help_articles set title = ${STALE.title}, body = ${STALE.body}, updated_by = ${E.id}
    where seed_key = ${seedKey}`;
}

/** Asserts the staging shape, so a fixture drifting back to 0148's (created_by E too) fails here. */
async function expectStagingShape(seedKey: string): Promise<void> {
  expect(await rowOf(seedKey)).toMatchObject({
    ...STALE,
    created_by: BOOTSTRAP_USER_ID,
    updated_by: E.id,
    deleted_at: null,
  });
}

describe('0149', () => {
  it('names the same 35 keys as 0148, each an entry of the help list', () => {
    const keys = namedKeys(FIX);
    const known = new Set(loadHelpArticles().map((entry) => entry.seedKey));
    expect(keys).toHaveLength(35);
    expect(new Set(keys)).toEqual(new Set(namedKeys(BROKEN)));
    expect(keys.filter((key) => !known.has(key))).toEqual([]);
    expect(keys).toContain(EDITED);
    expect(keys).toContain(DELETED);
  });

  it('restamps a named row whose only keeper stamp is updated_by, and the seed then restates it', async () => {
    await keeperEdit(EDITED);
    const entry = listed(EDITED);
    expect(entry.title).not.toBe(STALE.title);
    await expectStagingShape(EDITED);
    // Why the seed would skip it before the fix: `touched()` reads E on updated_by.
    await seedHelp(db);
    await expectStagingShape(EDITED);

    await run(FIX);
    expect(await rowOf(EDITED)).toMatchObject({
      ...STALE,
      created_by: BOOTSTRAP_USER_ID,
      updated_by: BOOTSTRAP_USER_ID,
    });

    await seedHelp(db);
    expect(await rowOf(EDITED)).toMatchObject({
      title: entry.title,
      body: entry.body,
      created_by: BOOTSTRAP_USER_ID,
      updated_by: BOOTSTRAP_USER_ID,
      deleted_at: null,
    });
  });

  it("leaves 0148's restamp of the same row reverted by the no-op rule", async () => {
    await keeperEdit(EDITED);
    await expectStagingShape(EDITED);

    await run(BROKEN);

    await expectStagingShape(EDITED);
  });

  it('leaves a named row a person deleted exactly as it was', async () => {
    await keeperEdit(DELETED);
    await sql`update help_articles set deleted_at = now(), deleted_by = ${E.id} where seed_key = ${DELETED}`;
    await keeperEdit(EDITED);
    const before = await rowOf(DELETED);
    expect(before).toMatchObject({ ...STALE, created_by: BOOTSTRAP_USER_ID, deleted_by: E.id });
    expect(before.deleted_at).not.toBeNull();

    await run(FIX);
    await seedHelp(db);

    expect(await rowOf(DELETED)).toEqual(before);
    // Positive check beside the absence: the same run handed the live named row back.
    expect(await rowOf(EDITED)).toMatchObject({
      title: listed(EDITED).title,
      updated_by: BOOTSTRAP_USER_ID,
    });
  });

  it('turns app.touch_row back off before its transaction moves on', async () => {
    await keeperEdit(EDITED);
    await expectStagingShape(EDITED);

    const setting = await run(FIX);

    expect(setting).not.toBe('on');
    // Positive check: the restamp inside the same transaction did run with the setting on.
    expect(await rowOf(EDITED)).toMatchObject({ updated_by: BOOTSTRAP_USER_ID });
  });

  it('leaves a keeper-edited row the migration does not name as the keeper wrote it', async () => {
    // A glossary term, since the migration names articles only; the assertion after the run proves it unnamed.
    const other = loadHelpArticles().find((entry) => entry.kind === 'term');
    if (!other) throw new Error('the help list has no glossary term');
    await keeperEdit(other.seedKey);
    await keeperEdit(EDITED);
    await expectStagingShape(other.seedKey);

    await run(FIX);
    expect(namedKeys(FIX)).not.toContain(other.seedKey);
    await seedHelp(db);

    await expectStagingShape(other.seedKey);
    expect(await rowOf(EDITED)).toMatchObject({ title: listed(EDITED).title });
  });
});
