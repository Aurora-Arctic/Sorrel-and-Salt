import { beforeAll, describe, expect, it } from 'vitest';
import type postgres from 'postgres';
import { B, E, F, asUser } from '../support/as-user';
import { run } from '../support/graphql/run';
import { useTestDatabase } from '../support/db/database';

// Who created and last edited a compendium entry are staff accounts; a signed-out reader of the public compendium is not told
// which (src/graphql/schema/audit.ts). Only a curator or a keeper reads them; every other reader, signed in or not, gets null.

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

type Stamps = { createdBy: string | null; updatedBy: string | null };
type Entry = { id: string; audit: Stamps; variants: { id: string; audit: Stamps }[] };
type Page = { compendium: { edges: { node: Entry }[] } };

const QUERY = `{
  compendium(first: 50) {
    edges { node { id audit { createdBy updatedBy } variants { id audit { createdBy updatedBy } } } }
  }
}`;

// Every stamp the first page carries, keyed by row id, as the database holds it.
let stored: Map<string, { createdBy: string; updatedBy: string }>;

beforeAll(async () => {
  const rows = await sql<{ id: string; created_by: string; updated_by: string }[]>`
    select id, created_by, updated_by from ingredients where workspace_id is null and deleted_at is null
    union all
    select v.id, v.created_by, v.updated_by from ingredient_variants v
      join ingredients i on i.id = v.ingredient_id
      where i.workspace_id is null and i.deleted_at is null and v.deleted_at is null`;
  stored = new Map(
    rows.map((row) => [row.id, { createdBy: row.created_by, updatedBy: row.updated_by }]),
  );
});

async function entriesAs(session: Parameters<typeof run>[0]): Promise<Entry[]> {
  const result = await run<Page>(session, QUERY);
  expect(result.errors).toBeUndefined();
  return result.data!.compendium.edges.map((edge) => edge.node);
}

const stampsOf = (entries: Entry[]) =>
  entries
    .flatMap((entry) => [entry, ...entry.variants])
    .map((row) => ({ id: row.id, ...row.audit }));

describe('the audit stamps of a compendium entry', () => {
  it('reads null for who created and edited each entry and form, signed out', async () => {
    const stamps = stampsOf(await entriesAs(null));
    // The preconditions: the page holds entries and forms, and the database has an account on each of their stamps.
    expect(stamps.length).toBeGreaterThan(1);
    expect(stamps.length).toBeGreaterThan((await entriesAs(null)).length);
    for (const row of stamps) {
      expect(stored.get(row.id)).toMatchObject({
        createdBy: expect.any(String),
        updatedBy: expect.any(String),
      });
    }

    for (const row of stamps) {
      expect(row, row.id).toEqual({ id: row.id, createdBy: null, updatedBy: null });
    }
  });

  it('reads the accounts on each entry and form for a curator', async () => {
    const stamps = stampsOf(await entriesAs(asUser(F)));

    expect(stamps.length).toBeGreaterThan(1);
    for (const row of stamps) {
      expect(row, row.id).toEqual({ id: row.id, ...stored.get(row.id)! });
    }
  });

  it('reads null for a signed-in reader who is neither a curator nor a keeper', async () => {
    const session = asUser(B);
    // The preconditions: B holds a session, is not unverified, and has no site role.
    expect(session.userId).toBe(B.id);
    expect(session.emailUnverified).toBeFalsy();
    expect(session.role).toBe('user');
    expect(session.role).not.toBe('curator');
    expect(session.role).not.toBe('admin');

    const stamps = stampsOf(await entriesAs(session));
    expect(stamps.length).toBeGreaterThan(1);
    for (const row of stamps) {
      expect(stored.get(row.id)).toMatchObject({ createdBy: expect.any(String) });
      expect(row, row.id).toEqual({ id: row.id, createdBy: null, updatedBy: null });
    }
  });

  it('reads the accounts on each entry and form for a keeper', async () => {
    const stamps = stampsOf(await entriesAs(asUser(E)));

    expect(stamps.length).toBeGreaterThan(1);
    for (const row of stamps) {
      expect(row, row.id).toEqual({ id: row.id, ...stored.get(row.id)! });
    }
  });
});
