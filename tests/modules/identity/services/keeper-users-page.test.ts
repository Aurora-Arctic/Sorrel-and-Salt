import { beforeAll, describe, expect, it } from 'vitest';
import type postgres from 'postgres';
import { BOOTSTRAP_USER_ID } from '@/db/bootstrap';
import { WORKSPACE_W_ID } from '@/db/seed/standard';
import { Forbidden } from '@/lib/errors';
import { countUsers, getKeeperUsersPage, listUsers } from '@/modules/identity';
import type { KeeperUsersQuery } from '@/modules/identity';
import { A, B, C, E, asUser } from '../../../support/as-user';
import { useTestDatabase } from '../../../support/db/database';

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

const ASK: KeeperUsersQuery = {
  query: '',
  awaitingApproval: false,
  timedOut: false,
  paused: false,
};

// Twenty-six users one name filter finds, so the list runs to a second page of one.
const PAGER = Array.from({ length: 26 }, (_, index) => ({
  id: `00000000-0000-0000-0000-0000000001${String(index).padStart(2, '0')}`,
  name: `Pager Testwort ${String(index).padStart(2, '0')}`,
}));
const PAGED: KeeperUsersQuery = { ...ASK, query: 'Pager Testwort' };

beforeAll(async () => {
  for (const { id, name } of PAGER) {
    await sql`
      insert into users (id, name, email, created_by, updated_by)
      values (${id}, ${name}, ${`pager-${id.slice(-2)}@users.test`}, ${id}, ${id})
    `;
  }
  await sql`
    insert into support_timeouts (user_id, until, note, lifted_at, created_by, updated_by)
    values (${B.id}, null, 'Testnote', null, ${E.id}, ${E.id})
  `;
  await sql`
    insert into user_access_pauses (user_id, until, note, lifted_at, lifted_by, created_by, updated_by)
    values (${C.id}, null, 'Testnote', null, null, ${E.id}, ${E.id})
  `;
});

describe('getKeeperUsersPage', () => {
  it('refuses anyone but a keeper as Forbidden, a user asked by id included', async () => {
    // Preconditions: A is a steward with no site role, and the same asks answer a keeper.
    expect(A.role).toBe('user');
    await expect(getKeeperUsersPage(asUser(E), { ...ASK, user: B.id })).resolves.toMatchObject({
      opened: { user: { id: B.id } },
    });

    await expect(getKeeperUsersPage(asUser(A), ASK)).rejects.toThrow(Forbidden);
    await expect(getKeeperUsersPage(asUser(A), { ...ASK, user: B.id })).rejects.toThrow(Forbidden);
  });

  it('answers a keeper the first page of the list, its count and its position', async () => {
    const page = await getKeeperUsersPage(asUser(E), PAGED);

    const first = await listUsers(
      asUser(E),
      { query: 'Pager Testwort' },
      {
        limit: 25,
        inverted: false,
      },
    );
    const { totalCount } = await countUsers(asUser(E), { query: 'Pager Testwort' }, undefined);
    expect(totalCount).toBe(26);
    expect(page.totalCount).toBe(26);
    expect(page.users.map((user) => user.id)).toEqual(first.map(({ node }) => node.id));
    expect(page.position).toEqual({ page: 1, pages: 2 });
    expect(page.pageInfo).toMatchObject({ hasNextPage: true, hasPreviousPage: false });
  });

  it('reads on after the cursor it answered, to the last page', async () => {
    const first = await getKeeperUsersPage(asUser(E), PAGED);
    expect(first.pageInfo.endCursor).toEqual(expect.any(String));

    const second = await getKeeperUsersPage(asUser(E), {
      ...PAGED,
      after: first.pageInfo.endCursor ?? undefined,
    });

    expect(second.users.map((user) => user.name)).toEqual(['Pager Testwort 25']);
    expect(second.position).toEqual({ page: 2, pages: 2 });
    expect(second.pageInfo).toMatchObject({ hasNextPage: false, hasPreviousPage: true });
  });

  it('gives the first page for a cursor the list cannot read', async () => {
    const page = await getKeeperUsersPage(asUser(E), { ...PAGED, after: 'not-a-cursor' });

    expect(page.users).toHaveLength(25);
    expect(page.position).toEqual({ page: 1, pages: 2 });
  });

  it('narrows the list by the filter it is asked', async () => {
    const page = await getKeeperUsersPage(asUser(E), { ...ASK, query: B.name });

    expect(page.users.map((user) => user.id)).toEqual([B.id]);
    expect(page.totalCount).toBe(1);
  });

  it("marks each row with the time-out and pause standing on it, and leaves the others' unmarked", async () => {
    const page = await getKeeperUsersPage(asUser(E), ASK);
    const byId = new Map(page.users.map((user) => [user.id, user]));

    expect(byId.get(B.id)).toMatchObject({ supportTimeout: { until: null } });
    expect(byId.get(B.id)?.accessPause).toBeUndefined();
    expect(byId.get(C.id)).toMatchObject({ accessPause: { until: null } });
    expect(byId.get(C.id)?.supportTimeout).toBeUndefined();
    expect(byId.get(A.id)).toMatchObject({ primaryAdmin: false, providers: expect.any(Array) });
    expect(byId.get(A.id)?.supportTimeout).toBeUndefined();
  });

  it('opens the user ?user= names with their covens, and the pauses a keeper may set on them', async () => {
    const page = await getKeeperUsersPage(asUser(E), { ...ASK, user: B.id });

    expect(page.opened?.user).toMatchObject({ id: B.id, name: B.name });
    expect(page.opened?.memberships).toEqual([
      expect.objectContaining({ workspaceId: WORKSPACE_W_ID, role: 'member' }),
    ]);
    expect(page.opened?.timeouts).toEqual([
      expect.objectContaining({ until: null, setBy: expect.objectContaining({ id: E.id }) }),
    ]);
    expect(page.opened?.pauses).toEqual([]);
  });

  it("gives no pauses on the keeper's own account, which no one pauses", async () => {
    const page = await getKeeperUsersPage(asUser(E), { ...ASK, user: E.id });

    expect(page.opened?.user).toMatchObject({ id: E.id });
    expect(page.opened?.pauses).toBeUndefined();
  });

  // The bootstrap user is live, and off the list.
  it.each([
    ['an id that is not one', 'not-an-id'],
    ['a user no live row holds', '00000000-0000-0000-0000-0000000009ff'],
    ['the bootstrap user', BOOTSTRAP_USER_ID],
  ])('opens no user for %s, and still answers the list', async (_case, raw) => {
    const page = await getKeeperUsersPage(asUser(E), { ...ASK, user: raw });

    expect(page.opened).toBeUndefined();
    expect(page.users.map((user) => user.id)).toContain(A.id);
  });

  it('opens no user without ?user=', async () => {
    const page = await getKeeperUsersPage(asUser(E), ASK);

    expect(page.users.map((user) => user.id)).toContain(B.id);
    expect(page.opened).toBeUndefined();
  });
});
