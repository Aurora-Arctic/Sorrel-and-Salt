import { beforeAll, describe, expect, it } from 'vitest';
import type postgres from 'postgres';
import { BOOTSTRAP_USER_ID } from '@/db/bootstrap';
import { Forbidden } from '@/lib/errors';
import { SIGNED_OUT_SENDER_ID } from '@/lib/support-sender';
import { SYSTEM_ACTOR_ID } from '@/lib/system-actor';
import { listSupportAssignees, listUsers } from '@/modules/identity';
import type { Cursor, PageRequest } from '@/lib/types';
import { A, C, D, E, F, asUser } from '../../../support/as-user';
import { useTestDatabase } from '../../../support/db/database';
import { asManualFix } from '../../../support/db/privileges';

// The people a keeper may assign a support request to, searched by name a page at a time: the live keepers and curators
// with no standing site access pause (claude-docs/components/support-requests.md).

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

const PAGE_SIZE = 25;
const FIRST_PAGE: PageRequest = { limit: PAGE_SIZE + 1, inverted: false };

// Enough keepers and curators that one sorted past them is not on the first page.
const STAFF = 30;
const staffId = (index: number) =>
  `00000000-0000-0000-0000-0000000002${String(index).padStart(2, '0')}`;
const LAST = '00000000-0000-0000-0000-0000000003a1';
const PAUSED_KEEPER = '00000000-0000-0000-0000-0000000003a2';
const PAUSED_CURATOR = '00000000-0000-0000-0000-0000000003a3';
const LIFTED_CURATOR = '00000000-0000-0000-0000-0000000003a4';
const DELETED_KEEPER = '00000000-0000-0000-0000-0000000003a5';
const PLAIN_USER = '00000000-0000-0000-0000-0000000003a6';

beforeAll(async () => {
  // A keeper or curator holds the creation flag, which the trigger on `users` asks a route for.
  await asManualFix(sql, async (tx) => {
    for (let index = 0; index < STAFF; index += 1) {
      const id = staffId(index);
      await tx`
        insert into users (id, name, email, role, can_create_workspace, created_by, updated_by)
        values (${id}, ${`Assignable Testwort ${String(index).padStart(2, '0')}`}, ${`assignable-${index}@users.test`},
                ${index % 2 === 0 ? 'admin' : 'curator'}, true, ${id}, ${id})
      `;
    }
    for (const [id, name, role] of [
      [LAST, 'Zinnia Farwort', 'curator'],
      [PAUSED_KEEPER, 'Paused Keeper Testwort', 'admin'],
      [PAUSED_CURATOR, 'Paused Curator Testwort', 'curator'],
      [LIFTED_CURATOR, 'Lifted Curator Testwort', 'curator'],
    ] as const) {
      await tx`
        insert into users (id, name, email, role, can_create_workspace, created_by, updated_by)
        values (${id}, ${name}, ${id.slice(-2) + '@assignees.test'}, ${role}, true, ${id}, ${id})
      `;
    }
    await tx`
      insert into users (id, name, email, role, can_create_workspace, created_by, updated_by, deleted_at, deleted_by)
      values (${DELETED_KEEPER}, 'Deleted Keeper Testwort', 'deleted-keeper@assignees.test', 'admin', true,
              ${DELETED_KEEPER}, ${DELETED_KEEPER}, now(), ${DELETED_KEEPER})
    `;
  });
  await sql`
    insert into users (id, name, email, created_by, updated_by)
    values (${PLAIN_USER}, 'Plain Testwort', 'plain@assignees.test', ${PLAIN_USER}, ${PLAIN_USER})
  `;
  await sql`
    insert into user_access_pauses (user_id, until, note, lifted_at, lifted_by, created_by, updated_by)
    values (${PAUSED_KEEPER}, null, 'Testnote', null, null, ${E.id}, ${E.id}),
           (${PAUSED_CURATOR}, now() + interval '1 day', 'Testnote', null, null, ${E.id}, ${E.id}),
           (${LIFTED_CURATOR}, null, 'Testnote', now(), ${E.id}, ${E.id}, ${E.id})
  `;
});

const idsOf = (page: { node: { id: string } }[]) => page.map((entry) => entry.node.id);

async function offered(query?: string, page: PageRequest = FIRST_PAGE): Promise<string[]> {
  return idsOf(await listSupportAssignees(asUser(E), { query }, page));
}

/** Every page, walked by the cursor of the last row of the one before. */
async function everyPage(query?: string): Promise<string[]> {
  const ids: string[] = [];
  let after: Cursor | undefined;
  for (;;) {
    const entries = await listSupportAssignees(asUser(E), { query }, { ...FIRST_PAGE, after });
    const page = entries.slice(0, PAGE_SIZE);
    ids.push(...idsOf(page));
    if (entries.length <= PAGE_SIZE) return ids;
    after = page[page.length - 1]!.cursor;
  }
}

describe('listSupportAssignees', () => {
  it('offers a keeper the live keepers and curators, by name and then id, and no one else', async () => {
    const expected = await sql<{ id: string }[]>`
      select id from users
      where deleted_at is null and role in ('admin', 'curator')
        and id not in (${PAUSED_KEEPER}, ${PAUSED_CURATOR})
        and id not in (${BOOTSTRAP_USER_ID}, ${SIGNED_OUT_SENDER_ID}, ${SYSTEM_ACTOR_ID})
      order by name, id
    `;
    // The precondition: both roles are among them, and a plain user and a deleted keeper exist to be left out.
    expect(expected.map((row) => row.id)).toEqual(expect.arrayContaining([E.id, F.id, LAST]));
    expect(
      await sql`select id from users where id = ${PLAIN_USER} and deleted_at is null`,
    ).toHaveLength(1);
    expect(await sql`select id from users where id = ${DELETED_KEEPER}`).toHaveLength(1);

    const all = await everyPage();

    expect(all).toEqual(expected.map((row) => row.id));
    expect(all).not.toContain(PLAIN_USER);
    expect(all).not.toContain(DELETED_KEEPER);
    for (const fixture of [A, C, D]) expect(all).not.toContain(fixture.id);
  });

  it('returns a page of the size asked for, with the one row past it that says another follows', async () => {
    const first = await listSupportAssignees(asUser(E), {}, FIRST_PAGE);
    expect(first).toHaveLength(PAGE_SIZE + 1);
  });

  it('finds by name a keeper or curator who is not on the first page, and pages on to them by cursor', async () => {
    // The precondition: unsearched, the person is past the first page, so only the search or the cursor can reach them.
    expect((await offered()).slice(0, PAGE_SIZE)).not.toContain(LAST);

    expect(await offered('zinnia')).toEqual([LAST]);
    expect(await offered('  FARWORT  ')).toEqual([LAST]);
    expect(await everyPage()).toContain(LAST);
  });

  it('narrows by a typed name to the keepers and curators alone, leaving out a plain user the text also matches', async () => {
    const [plain] = await sql`select name from users where id = ${PLAIN_USER}`;
    expect(plain!.name).toMatch(/testwort/i);

    const matched = await everyPage('testwort');

    expect(matched).toHaveLength(STAFF + 1);
    expect(matched).toEqual(expect.arrayContaining([staffId(0), staffId(1), LIFTED_CURATOR]));
    expect(matched).not.toContain(PLAIN_USER);
  });

  it('treats a blank search as none', async () => {
    expect(await everyPage('   ')).toEqual(await everyPage());
  });

  it('offers no keeper or curator whose site access is paused, and offers one whose pause was lifted', async () => {
    // The preconditions: the paused people hold an assignable role, and listUsers still finds them, so only the pause
    // can leave them out.
    const roles = await sql<{ id: string; role: string }[]>`
      select id, role::text from users where id in (${PAUSED_KEEPER}, ${PAUSED_CURATOR}) order by name
    `;
    expect(roles.map((row) => row.role).sort()).toEqual(['admin', 'curator']);
    const paused = await listUsers(asUser(E), { query: 'paused', paused: true }, FIRST_PAGE);
    expect(idsOf(paused).sort()).toEqual([PAUSED_CURATOR, PAUSED_KEEPER].sort());

    expect(await offered('paused')).toEqual([]);
    const all = await everyPage();
    expect(all).not.toContain(PAUSED_KEEPER);
    expect(all).not.toContain(PAUSED_CURATOR);
    expect(await offered('lifted curator')).toEqual([LIFTED_CURATOR]);
  });

  it.each([
    ['a curator', F, 'curator'],
    ['a signed-in user who is neither', A, 'user'],
    ['an observer of a coven', C, 'user'],
  ] as const)(
    'refuses %s asking directly, though the list holds them and others',
    async (_who, user, role) => {
      // The preconditions: the asker is signed in, holds this role, and a keeper asking gets rows, the curator's own
      // among them, so the refusal is the check and not an empty list.
      expect(asUser(user).role).toBe(role);
      const all = await everyPage();
      expect(all).toContain(E.id);
      expect(all).toContain(F.id);

      await expect(listSupportAssignees(asUser(user), {}, FIRST_PAGE)).rejects.toBeInstanceOf(
        Forbidden,
      );
      await expect(
        listSupportAssignees(asUser(user), { query: 'zinnia' }, FIRST_PAGE),
      ).rejects.toBeInstanceOf(Forbidden);
    },
  );
});
