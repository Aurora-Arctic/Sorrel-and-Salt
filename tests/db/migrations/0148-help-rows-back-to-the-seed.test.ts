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

// Tests `0148`, which hands named help rows a keeper stamped back to the seed by restamping them as the bootstrap user, so the
// next seed run restates them to the list's text. A row a person deleted stays theirs. The test database is already migrated,
// so the statements run again over rows each case writes.

const FILE = fromRoot('src/db/migrations/0148_help-rows-back-to-the-seed.sql');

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
const migration = () => readFileSync(FILE, 'utf8');

const statements = () =>
  migration()
    .split('--> statement-breakpoint')
    .map((statement) => statement.replace(/^\s*--.*$/gm, '').trim())
    .filter(Boolean);

const run = async () => {
  for (const statement of statements()) await sql.unsafe(statement);
};

/** Every quoted key inside the migration's `seed_key in (...)` list. */
function namedKeys(): string[] {
  const list = /seed_key\s+in\s*\(([^)]*)\)/i.exec(migration());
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

/** Overwrites a row's text as a keeper would, stamping both audit columns as person E. */
async function keeperEdit(seedKey: string): Promise<void> {
  await sql`
    update help_articles set title = ${STALE.title}, body = ${STALE.body}, created_by = ${E.id}, updated_by = ${E.id}
    where seed_key = ${seedKey}`;
}

describe('0148', () => {
  it('names 35 keys, each an entry of the help list', () => {
    const keys = namedKeys();
    const known = new Set(loadHelpArticles().map((entry) => entry.seedKey));
    expect(keys).toHaveLength(35);
    expect(new Set(keys).size).toBe(35);
    expect(keys.filter((key) => !known.has(key))).toEqual([]);
    expect(keys).toContain(EDITED);
    expect(keys).toContain(DELETED);
  });

  it('lets the seed restate a named row a keeper edited', async () => {
    await keeperEdit(EDITED);
    const entry = listed(EDITED);
    // Why the seed would skip it: stale text under a person's stamps.
    expect(entry.title).not.toBe(STALE.title);
    expect(await rowOf(EDITED)).toMatchObject({ ...STALE, created_by: E.id, updated_by: E.id });
    await seedHelp(db);
    expect(await rowOf(EDITED)).toMatchObject({ ...STALE, updated_by: E.id });

    await run();
    await seedHelp(db);

    expect(await rowOf(EDITED)).toMatchObject({
      title: entry.title,
      body: entry.body,
      created_by: BOOTSTRAP_USER_ID,
      updated_by: BOOTSTRAP_USER_ID,
      deleted_at: null,
    });
  });

  it('leaves a named row a person deleted deleted, with its text', async () => {
    await keeperEdit(DELETED);
    await sql`update help_articles set deleted_at = now(), deleted_by = ${E.id} where seed_key = ${DELETED}`;
    await keeperEdit(EDITED);
    const before = await rowOf(DELETED);
    expect(before).toMatchObject({ ...STALE, deleted_by: E.id });
    expect(before.deleted_at).not.toBeNull();

    await run();
    await seedHelp(db);

    expect(await rowOf(DELETED)).toEqual(before);
    // Positive check beside the absence: the same run handed the live named row back.
    expect(await rowOf(EDITED)).toMatchObject({
      title: listed(EDITED).title,
      updated_by: BOOTSTRAP_USER_ID,
    });
  });

  it('leaves a keeper-edited row the migration does not name as the keeper wrote it', async () => {
    // A glossary term, since the migration names articles only; the first assertion after the run proves it unnamed.
    const other = loadHelpArticles().find((entry) => entry.kind === 'term');
    if (!other) throw new Error('the help list has no glossary term');
    await keeperEdit(other.seedKey);
    await keeperEdit(EDITED);
    expect(await rowOf(other.seedKey)).toMatchObject({ ...STALE, updated_by: E.id });

    await run();
    expect(namedKeys()).not.toContain(other.seedKey);
    await seedHelp(db);

    expect(await rowOf(other.seedKey)).toMatchObject({
      ...STALE,
      created_by: E.id,
      updated_by: E.id,
    });
    expect(await rowOf(EDITED)).toMatchObject({ title: listed(EDITED).title });
  });
});
