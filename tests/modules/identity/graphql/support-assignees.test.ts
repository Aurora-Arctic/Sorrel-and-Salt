import { beforeAll, describe, expect, it } from 'vitest';
import type postgres from 'postgres';
import type { Session } from '@/lib/session';
import { A, E, F, asUser } from '../../../support/as-user';
import { useTestDatabase } from '../../../support/db/database';
import { asManualFix } from '../../../support/db/privileges';
import { run } from '../../../support/graphql/run';
import type { SupportAssigneesQueryResult } from './types';

// The support assignee picker's search, as the browser asks it: /api/graphql's `supportAssignees`, a cursor page of the
// keepers and curators a request may be assigned to. The service owns the filtering; this proves the field passes the
// search and the page through, and is refused to anyone but a keeper.

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

const STAFF = 30;
const LAST = '00000000-0000-0000-0000-0000000004a1';

beforeAll(async () => {
  await asManualFix(sql, async (tx) => {
    for (let index = 0; index < STAFF; index += 1) {
      const id = `00000000-0000-0000-0000-0000000004${String(index).padStart(2, '0')}`;
      await tx`
        insert into users (id, name, email, role, can_create_workspace, created_by, updated_by)
        values (${id}, ${`Assignable Testwort ${String(index).padStart(2, '0')}`}, ${`assignable-${index}@users.test`},
                ${index % 2 === 0 ? 'admin' : 'curator'}, true, ${id}, ${id})
      `;
    }
    await tx`
      insert into users (id, name, email, role, can_create_workspace, created_by, updated_by)
      values (${LAST}, 'Zinnia Farwort', 'zinnia@assignees.test', 'curator', true, ${LAST}, ${LAST})
    `;
  });
});

const SEARCH = `
  query SupportAssigneesUnderTest($query: String, $first: Int, $after: String) {
    supportAssignees(query: $query, first: $first, after: $after) {
      edges { cursor node { id name } }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

const search = (session: Session | null, variables: Record<string, unknown> = {}) =>
  run(session, SEARCH, variables);

async function answered(variables: Record<string, unknown> = {}) {
  const result = await search(asUser(E), variables);
  expect(result.errors).toBeUndefined();
  return (result.data as unknown as SupportAssigneesQueryResult).supportAssignees;
}

describe('Query.supportAssignees', () => {
  it('answers a keeper a first page of keepers and curators, saying another follows', async () => {
    const page = await answered({ first: 10 });

    expect(page.edges).toHaveLength(10);
    expect(page.pageInfo.hasNextPage).toBe(true);
    expect(page.edges.map((edge) => edge.node.id)).not.toContain(A.id);
  });

  it('finds by the typed name a curator past the first page, and reaches them by the page cursor', async () => {
    const first = await answered({ first: 10 });
    // The precondition: unsearched, the curator is not on the first page.
    expect(first.edges.map((edge) => edge.node.id)).not.toContain(LAST);

    expect((await answered({ query: 'zinnia' })).edges.map((edge) => edge.node)).toEqual([
      { id: LAST, name: 'Zinnia Farwort' },
    ]);

    const seen: string[] = [];
    let after: string | null = null;
    for (;;) {
      const page = await answered({ first: 10, after });
      seen.push(...page.edges.map((edge) => edge.node.id));
      if (!page.pageInfo.hasNextPage) break;
      after = page.pageInfo.endCursor;
    }
    expect(seen).toContain(LAST);
    expect(seen).toEqual(expect.arrayContaining([E.id, F.id]));
    expect(new Set(seen).size).toBe(seen.length);
  });

  it.each([
    ['a curator', F, 'curator'],
    ['a signed-in user who is neither', A, 'user'],
  ] as const)(
    'refuses %s asking directly, which a keeper is answered',
    async (_who, user, role) => {
      // The preconditions: the asker holds this role, and the same query answers a keeper with rows, so the refusal is
      // the check and not an empty list.
      expect(asUser(user).role).toBe(role);
      expect((await answered({ query: 'zinnia' })).edges).toHaveLength(1);

      const result = await search(asUser(user), { query: 'zinnia' });

      expect(result.data?.supportAssignees ?? null).toBeNull();
      expect(result.errors).toHaveLength(1);
      expect(result.errors?.[0]).toMatchObject({
        path: ['supportAssignees'],
        extensions: { code: 'FORBIDDEN' },
      });
    },
  );
});
