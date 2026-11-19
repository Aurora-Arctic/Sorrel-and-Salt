import { beforeEach, describe, expect, it } from 'vitest';
import type postgres from 'postgres';
import { withAudit } from '@/db/repository';
import { WORKSPACE_W_ID } from '@/db/seed/standard';
import { type Membership, assertMembership } from '@/modules/coven';
import type { SpellVisibility } from '@/modules/grimoire';
import { spells } from '@/modules/grimoire/schema/spells';
import { A, B, asUser } from '../../support/as-user';
import { useTestDatabase } from '../../support/db/database';
import { insertSpell } from '../../support/db/insert-spell';
import { makeSpell } from '../../support/fixtures';

// The three by-id spell writers answer to the reader rule themselves, not only to the service's earlier read
// (claude-docs/db/spell-visibility.md). Each call goes straight to the writer, so no service read stands in front of it.
// A steward, A, holds every spell permission in W but may not read B's private spell; each refusal first shows the
// same write lands on B's private spell for B, and on B's shared spell for A, so only the visibility rule can stop it.

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

beforeEach(async () => {
  await sql`truncate spells cascade`;
});

type User = typeof A;

const proofFor = (user: User): Promise<Membership> =>
  assertMembership(asUser(user), WORKSPACE_W_ID, { spell: ['update', 'delete'] });

const spellBy = (author: User, visibility: SpellVisibility): Promise<string> =>
  insertSpell(
    sql,
    makeSpell({ workspaceId: WORKSPACE_W_ID, visibility, title: 'Testwort Draught' }),
    author.id,
  );

async function rowOf(id: string) {
  const [row] = await sql<
    { title: string; workspace_id: string; visibility: string; deleted: boolean }[]
  >`
    select title, workspace_id, visibility, deleted_at is not null as deleted
    from spells where id = ${id}`;
  return row;
}

type Writer = Parameters<Parameters<typeof withAudit>[1]>[0];
type Write = (write: Writer, membership: Membership, id: string) => Promise<unknown[]>;

const retitled = async (id: string) => (await rowOf(id)).title === 'Testwort Tonic';

const writers: [string, Write, (id: string) => Promise<boolean>][] = [
  [
    'updateByIdInWorkspace',
    (write, membership, id) =>
      write.updateByIdInWorkspace(membership, spells, id, { title: 'Testwort Tonic' }),
    retitled,
  ],
  [
    'updateRevisioned at its revision',
    (write, membership, id) =>
      write.updateRevisioned(membership, spells, id, 1, { title: 'Testwort Tonic' }),
    retitled,
  ],
  [
    'updateRevisioned with a null revision',
    (write, membership, id) =>
      write.updateRevisioned(membership, spells, id, null, { title: 'Testwort Tonic' }),
    retitled,
  ],
  [
    'softDeleteByIdInWorkspace',
    (write, membership, id) => write.softDeleteByIdInWorkspace(membership, spells, id),
    async (id) => (await rowOf(id)).deleted,
  ],
];

/** `user`'s write straight to the writer, with no service read in front of it. */
async function writeAs(user: User, id: string, write: Write): Promise<unknown[]> {
  const membership = await proofFor(user);
  return withAudit(asUser(user), (writer) => write(writer, membership, id));
}

describe.each(writers)('%s on a spell', (_name, write, landed) => {
  it('lands for the author of a private spell', async () => {
    const id = await spellBy(B, 'private');

    const rows = await writeAs(B, id, write);

    expect(rows).toHaveLength(1);
    expect(await landed(id)).toBe(true);
  });

  it('lands for another member on a shared spell', async () => {
    const id = await spellBy(B, 'workspace');

    const rows = await writeAs(A, id, write);

    expect(rows).toHaveLength(1);
    expect(await landed(id)).toBe(true);
  });

  it('refuses, by id, another member’s private spell in the same coven', async () => {
    const id = await spellBy(B, 'private');
    const membership = await proofFor(A);
    // The preconditions: the spell is live, in the proof's coven, and A's proof allows the write.
    expect(membership.workspaceId).toBe(WORKSPACE_W_ID);
    expect(await rowOf(id)).toEqual({
      title: 'Testwort Draught',
      workspace_id: WORKSPACE_W_ID,
      visibility: 'private',
      deleted: false,
    });

    const rows = await writeAs(A, id, write);

    expect(rows).toEqual([]);
    expect(await landed(id)).toBe(false);
    expect(await rowOf(id)).toMatchObject({ title: 'Testwort Draught', deleted: false });
  });
});
