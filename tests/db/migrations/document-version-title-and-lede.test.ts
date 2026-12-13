import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import type postgres from 'postgres';
import { useTestDatabase } from '../../support/db/database';
import { insertDocument, insertDocumentVersion } from '../../support/db/insert-document';
import { fromRoot } from '../../support/paths';
import { E } from '../../support/as-user';

// A migration test, retired once the migration is in production's journal. It gives every document version a title and a lede,
// filled from its document's. The migration is found by what it adds rather than by its tag, which is not fixed until it lands.
// The test database is already migrated, so only the fill runs again, over rows each case writes with the columns still blank.

const MIGRATIONS = fromRoot('src/db/migrations');
const ADDS_TITLE = /ALTER TABLE "document_versions" ADD COLUMN "title"/;

const files = readdirSync(MIGRATIONS)
  .filter((name) => name.endsWith('.sql'))
  .filter((name) => ADDS_TITLE.test(readFileSync(`${MIGRATIONS}/${name}`, 'utf8')));

const FILL = files.flatMap((name) =>
  readFileSync(`${MIGRATIONS}/${name}`, 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) => statement.replace(/^\s*--.*$/gm, '').trim())
    .filter((statement) => statement.startsWith('UPDATE')),
);

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

const run = async () => {
  for (const statement of FILL) await sql.unsafe(statement);
};

const headingsOf = (documentId: string) =>
  sql<{ number: number; title: string; lede: string }[]>`
    select number, title, lede from document_versions where document_id = ${documentId} order by number`;

let privacy: string;
let disclaimer: string;

beforeEach(async () => {
  await sql`truncate documents cascade`;
  privacy = await insertDocument(
    sql,
    { key: 'privacy', title: 'Fixture Policy', lede: 'What the fixture keeps.' },
    E.id,
  );
  disclaimer = await insertDocument(
    sql,
    { key: 'disclaimer', title: 'Fixture Disclaimer', lede: 'What the fixture disclaims.' },
    E.id,
  );
  // As the migration finds them: every version, published, draft or deleted, holds no title or lede yet.
  const blank = { title: '', lede: '' };
  await insertDocumentVersion(sql, privacy, { number: 1, ...blank }, E.id);
  await insertDocumentVersion(sql, privacy, { number: 2, ...blank, deleted_at: new Date() }, E.id);
  await insertDocumentVersion(sql, privacy, { number: 3, ...blank, status: 'draft' }, E.id);
  await insertDocumentVersion(sql, disclaimer, { number: 1, ...blank }, E.id);
});

describe('the document version title and lede migration', () => {
  it('is one migration with a fill to run', () => {
    expect(files).toHaveLength(1);
    expect(FILL.length).toBeGreaterThan(0);
  });

  it('fills every version of each document, published, draft or deleted, from that document’s title and lede', async () => {
    // Precondition: nothing is filled before the fill runs.
    expect((await headingsOf(privacy)).map(({ title }) => title)).toEqual(['', '', '']);

    await run();

    expect(await headingsOf(privacy)).toEqual([
      { number: 1, title: 'Fixture Policy', lede: 'What the fixture keeps.' },
      { number: 2, title: 'Fixture Policy', lede: 'What the fixture keeps.' },
      { number: 3, title: 'Fixture Policy', lede: 'What the fixture keeps.' },
    ]);
    expect(await headingsOf(disclaimer)).toEqual([
      { number: 1, title: 'Fixture Disclaimer', lede: 'What the fixture disclaims.' },
    ]);
  });
});
