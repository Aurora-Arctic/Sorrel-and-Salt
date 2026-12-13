import { beforeEach, describe, expect, it } from 'vitest';
import type postgres from 'postgres';
import { orderHelpFaq, orderHelpGuides } from '@/modules/help';
import { HELP_ID_LIST_LIMIT } from '@/modules/help/validation/limits';
import { B, E, asUser } from '../../../support/as-user';
import { useTestDatabase } from '../../../support/db/database';
import { helpArticleRow } from '../../../support/db/insert-help-article';
import { expectRefusedAt, refusalOf } from '../../../support/input-caps';

// The ordering mutations take a bare id list. Each list sent here is every live entry exactly once, which the service
// accepts today at any length, so a refusal is the cap's alone.

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

beforeEach(async () => {
  await sql`truncate help_articles cascade`;
});

/** `count` live entries of `kind`, top-level and public, in one insert; their ids in position order. */
async function liveEntries(kind: 'faq' | 'article', count: number, from = 1): Promise<string[]> {
  const rows = Array.from({ length: count }, (_, index) =>
    helpArticleRow({ kind, position: from + index }, B.id),
  );
  const inserted = await sql<{ id: string; position: number }[]>`
    insert into help_articles ${sql(rows as never)}
    returning id, position`;
  return [...inserted].sort((a, b) => a.position - b.position).map((row) => row.id);
}

describe.each([
  { list: 'FAQ entries', kind: 'faq', order: orderHelpFaq },
  { list: 'guides', kind: 'article', order: orderHelpGuides },
] as const)('ordering the $list', ({ kind, order }) => {
  it('places a list at the cap, and refuses one over it', async () => {
    const ids = await liveEntries(kind, HELP_ID_LIST_LIMIT);
    expect(await refusalOf(order(asUser(E), ids))).toBeUndefined();

    const [another] = await liveEntries(kind, 1, HELP_ID_LIST_LIMIT + 1);
    await expectRefusedAt(order(asUser(E), [...ids, another!]), ['ids']);
  });
});
