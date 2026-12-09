import { beforeEach, describe, expect, it } from 'vitest';
import { sql as sqlExpression } from 'drizzle-orm';
import type postgres from 'postgres';
import {
  findGrimoireCategoryCounts,
  findGrimoireCount,
  findGrimoireFacetCounts,
  findGrimoirePage,
  findManyInSpells,
  findOneSpell,
  findPageInReadableSpells,
  type GrimoireQuery,
  type SortPart,
} from '@/db/repository';
import { WORKSPACE_W_ID, WORKSPACE_X_ID } from '@/db/seed/standard';
import { type Membership, assertMembership } from '@/modules/coven';
import type { SpellVisibility } from '@/modules/grimoire';
import { spellSteps } from '@/modules/grimoire/schema/spell-steps';
import { GRIMOIRE_ORDERS, spells } from '@/modules/grimoire/schema/spells';
import { A, B, D, asUser } from '../../support/as-user';
import { useTestDatabase } from '../../support/db/database';
import {
  insertDeity,
  insertDeityLink,
  insertIngredient,
  insertVariant,
} from '../../support/db/insert-ingredient';
import { insertSpell } from '../../support/db/insert-spell';
import {
  type IngredientFixture,
  type Overrides,
  makeIngredient,
  makeSpell,
  makeVariant,
} from '../../support/fixtures';
import type { Cursor, PageRequest } from '@/lib/types';
import type { User } from './types';

// The cursor-page reader for spells and the tables hung off a spell, `findPageInReadableSpells`. It ANDs `readableSpells` itself, so a page holds only what the direct-id read would return:
// the coven's shared spells and this reader's own private ones (DESIGN.md §5, CLAUDE.md rule 7). Every refusal first proves the row is there and its author pages it.

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

beforeEach(async () => {
  await sql`truncate spells cascade`;
});

const byTitle: SortPart = {
  expression: sqlExpression`coalesce(${spells.title}, '')`,
  type: 'text',
};

const FIRST_PAGE: PageRequest = { limit: 100, inverted: false };

const proofFor = (user: User, workspaceId: string = WORKSPACE_W_ID): Promise<Membership> =>
  assertMembership(asUser(user), workspaceId, { spell: ['read'] });

const spellBy = (
  author: User,
  title: string,
  visibility: SpellVisibility,
  workspaceId: string = WORKSPACE_W_ID,
): Promise<string> =>
  insertSpell(
    sql,
    makeSpell({ title, visibility, workspaceId, steps: [{ body: `${title}, stirred.` }] }),
    author.id,
  );

const spellPage = async (membership: Membership) =>
  (await findPageInReadableSpells(membership, spells, [byTitle], FIRST_PAGE)).map(
    (entry) => entry.node.title,
  );

const stepPage = async (membership: Membership) =>
  (await findPageInReadableSpells(membership, spellSteps, [spellSteps.position], FIRST_PAGE))
    .map((entry) => entry.node.body)
    .sort();

describe('findPageInReadableSpells', () => {
  beforeEach(async () => {
    await spellBy(A, 'Ash Ward', 'workspace');
    await spellBy(A, 'Birch Charm', 'private');
    await spellBy(B, 'Cedar Knot', 'private');
    await spellBy(D, 'Damson Seal', 'workspace', WORKSPACE_X_ID);
  });

  it('pages the coven’s shared spells and the reader’s own private ones, and nothing else', async () => {
    // The precondition: B's private spell and X's shared spell are there, and
    // each is paged by someone the rule admits.
    expect(await spellPage(await proofFor(B))).toEqual(['Ash Ward', 'Cedar Knot']);
    expect(await spellPage(await proofFor(D, WORKSPACE_X_ID))).toEqual(['Damson Seal']);

    expect(await spellPage(await proofFor(A))).toEqual(['Ash Ward', 'Birch Charm']);
  });

  it('pages a spell-scoped table only under the spells the reader may read', async () => {
    expect(await stepPage(await proofFor(B))).toEqual([
      'Ash Ward, stirred.',
      'Cedar Knot, stirred.',
    ]);
    expect(await stepPage(await proofFor(D, WORKSPACE_X_ID))).toEqual(['Damson Seal, stirred.']);

    expect(await stepPage(await proofFor(A))).toEqual([
      'Ash Ward, stirred.',
      'Birch Charm, stirred.',
    ]);
  });

  it('leaves out a soft-deleted spell and a soft-deleted step', async () => {
    const owner = await proofFor(A);
    expect(await spellPage(owner)).toEqual(['Ash Ward', 'Birch Charm']);

    await sql`update spells set deleted_at = now(), deleted_by = ${A.id} where title = 'Ash Ward'`;
    await sql`
      update spell_steps set deleted_at = now(), deleted_by = ${A.id}
      where body = 'Birch Charm, stirred.'`;

    expect(await spellPage(owner)).toEqual(['Birch Charm']);
    expect(await stepPage(owner)).toEqual([]);
  });

  it('continues from a cursor under the same rule', async () => {
    const owner = await proofFor(A);
    const [first, ...rest] = await findPageInReadableSpells(owner, spells, [byTitle], {
      limit: 1,
      inverted: false,
    });
    expect(first.node.title).toBe('Ash Ward');
    expect(rest).toEqual([]);

    const next = await findPageInReadableSpells(owner, spells, [byTitle], {
      limit: 10,
      inverted: false,
      after: first.cursor,
    });
    expect(next.map((entry) => entry.node.title)).toEqual(['Birch Charm']);
  });
});

describe('findGrimoirePage', () => {
  const stamp = (ids: string | string[], created: string, updated: string) =>
    sql.begin(async (tx) => {
      await tx`alter table spells disable trigger set_updated_at`;
      await tx`
        update spells
        set created_at = now() - ${created}::interval, updated_at = now() - ${updated}::interval
        where id in ${sql([ids].flat())}`;
    });

  async function grimoire() {
    const birch = await spellBy(A, 'Birch Charm', 'workspace');
    const alder = await spellBy(A, 'Alder Jar', 'workspace');
    const cedar = await spellBy(A, 'Cedar Knot', 'workspace');
    const hidden = await spellBy(B, 'Ash Ward', 'private');
    // Before the stamps, which the trigger would otherwise overwrite.
    await sql`update spells set status = 'complete' where id in ${sql([birch, cedar])}`;
    await stamp(birch, '4 days', '1 day');
    await stamp(alder, '3 days', '3 days');
    await stamp(cedar, '2 days', '2 days');
    // The precondition: B reads their own spell, which A's pages leave out.
    expect(await findOneSpell(await proofFor(B), hidden)).toMatchObject({ id: hidden });
    return { birch, alder, cedar };
  }

  const pageOf = async (query: GrimoireQuery, page: PageRequest = FIRST_PAGE) =>
    (await findGrimoirePage(await proofFor(A), page, query)).map((entry) => entry.node.id);

  it.each([
    ['UPDATED_DESC', ['birch', 'cedar', 'alder']],
    ['CREATED_DESC', ['cedar', 'alder', 'birch']],
    ['TITLE_ASC', ['alder', 'birch', 'cedar']],
  ] as const)('pages the readable spells in %s order', async (order, expected) => {
    const ids = await grimoire();

    expect(await pageOf({ order })).toEqual(expected.map((name) => ids[name]));
  });

  it('pages an untitled draft after every titled spell under TITLE_ASC', async () => {
    const ids = await grimoire();
    const untitled = await spellBy(A, 'Untitled', 'workspace');
    await sql`update spells set title = null where id = ${untitled}`;
    // The precondition: an untitled title reads as empty text, which would
    // sort before every titled spell without the untitled-last key.
    const [{ title }] = await sql<{ title: string | null }[]>`
      select title from spells where id = ${untitled}`;
    expect(title).toBeNull();

    expect(await pageOf({ order: 'TITLE_ASC' })).toEqual([
      ids.alder,
      ids.birch,
      ids.cedar,
      untitled,
    ]);
  });

  it.each(GRIMOIRE_ORDERS)(
    'pages spells that tie on every %s key once each, by id, one at a time',
    async (order) => {
      const tied: string[] = [];
      for (let i = 0; i < 3; i++) tied.push(await spellBy(A, 'Testing Jar', 'workspace'));
      await stamp(tied, '1 day', '1 day');

      const walked: string[] = [];
      let after: Cursor | undefined;
      for (;;) {
        const [entry, ...rest] = await findGrimoirePage(
          await proofFor(A),
          { limit: 1, inverted: false, after },
          { order },
        );
        expect(rest).toEqual([]);
        if (!entry) break;
        walked.push(entry.node.id);
        after = entry.cursor;
      }

      expect(walked).toEqual(await pageOf({ order }));
      expect(walked).toEqual([...tied].sort());
    },
  );

  it.each([
    ['complete', ['birch', 'cedar']],
    ['draft', ['alder']],
    [undefined, ['birch', 'cedar', 'alder']],
  ] as const)('keeps only the spells of status %s, in SQL', async (status, expected) => {
    const ids = await grimoire();

    expect(await pageOf({ order: 'UPDATED_DESC', status })).toEqual(
      expected.map((name) => ids[name]),
    );
  });
});

describe('findManyInSpells', () => {
  it('reads the rows of every readable spell named, and none of a spell the reader may not read, named by id', async () => {
    const shared = await spellBy(A, 'Ash Ward', 'workspace');
    const own = await spellBy(A, 'Birch Charm', 'private');
    const bPrivate = await spellBy(B, 'Cedar Knot', 'private');
    const elsewhere = await spellBy(D, 'Damson Seal', 'workspace', WORKSPACE_X_ID);
    // The precondition: B reads their own spell's step, D theirs.
    expect(await findManyInSpells(await proofFor(B), spellSteps, [bPrivate])).toHaveLength(1);
    expect(
      await findManyInSpells(await proofFor(D, WORKSPACE_X_ID), spellSteps, [elsewhere]),
    ).toHaveLength(1);

    const rows = await findManyInSpells(await proofFor(A), spellSteps, [
      shared,
      own,
      bPrivate,
      elsewhere,
    ]);

    expect(rows.map((row) => row.spellId).sort()).toEqual([shared, own].sort());
  });

  it('reads nothing for no ids', async () => {
    expect(await findManyInSpells(await proofFor(A), spellSteps, [])).toEqual([]);
  });
});

describe('the grimoire search and category filter', () => {
  const spellWith = (
    author: User,
    title: string,
    { intent = null, categories = [], visibility = 'workspace' as SpellVisibility } = {} as {
      intent?: string | null;
      categories?: string[];
      visibility?: SpellVisibility;
    },
  ) =>
    insertSpell(
      sql,
      makeSpell({ title, intent, categories, visibility, workspaceId: WORKSPACE_W_ID }),
      author.id,
    );

  const categoryId = async (name: string): Promise<string> => {
    const [row] = await sql<{ id: string }[]>`
      select id from categories where name = ${name} and deleted_at is null`;
    return row.id;
  };

  const idsOf = async (user: User, query: GrimoireQuery) =>
    (await findGrimoirePage(await proofFor(user), FIRST_PAGE, query))
      .map((entry) => entry.node.id)
      .sort();

  const countOf = async (user: User, query: GrimoireQuery) =>
    (await findGrimoireCount(await proofFor(user), query, undefined)).totalCount;

  async function grimoire() {
    const hearth = await spellWith(A, 'Hearth Charm', { categories: ['Protection'] });
    const calm = await spellWith(A, 'Moon Jar', {
      intent: 'To keep the hearth calm',
      categories: ['Cleansing'],
    });
    const birch = await spellWith(A, 'Birch Knot', { categories: ['Cleansing', 'Protection'] });
    const hidden = await spellWith(B, 'Hearth Ward', {
      intent: 'A hearth of my own',
      categories: ['Cleansing', 'Protection'],
      visibility: 'private',
    });
    return { hearth, calm, birch, hidden };
  }

  it('keeps the spells whose title or intent matches the search, and never another member’s private one', async () => {
    const ids = await grimoire();
    // The precondition: B's own private spell matches the same search.
    expect(await idsOf(B, { order: 'UPDATED_DESC', query: 'hearth' })).toContain(ids.hidden);

    expect(await idsOf(A, { order: 'UPDATED_DESC', query: 'hearth' })).toEqual(
      [ids.hearth, ids.calm].sort(),
    );
    expect(await countOf(A, { order: 'UPDATED_DESC', query: 'hearth' })).toBe(2);
  });

  it('ranks a search best match first, whatever the chosen order, and counts before a cursor in that rank', async () => {
    const inIntent = await spellWith(A, 'Moon Jar', { intent: 'To keep the hearth calm' });
    const later = await spellWith(A, 'Old Hearth');
    const early = await spellWith(A, 'Hearth Charm');
    const ranked = async (order: GrimoireQuery['order']) =>
      (await findGrimoirePage(await proofFor(A), FIRST_PAGE, { order, query: 'hearth' })).map(
        (entry) => entry.node.id,
      );
    // Why the order is the rank's: without a search, newest first lists them the other way.
    expect(
      (await findGrimoirePage(await proofFor(A), FIRST_PAGE, { order: 'CREATED_DESC' })).map(
        (entry) => entry.node.id,
      ),
    ).toEqual([early, later, inIntent]);

    for (const order of ['CREATED_DESC', 'TITLE_ASC'] as const) {
      expect(await ranked(order)).toEqual([early, later, inIntent]);
    }
    const page = await findGrimoirePage(await proofFor(A), FIRST_PAGE, {
      order: 'CREATED_DESC',
      query: 'hearth',
    });
    await expect(
      findGrimoireCount(
        await proofFor(A),
        { order: 'CREATED_DESC', query: 'hearth' },
        page[2].cursor,
      ),
    ).resolves.toEqual({ totalCount: 3, countBefore: 2 });
  });

  it('folds accents and case as the ingredient search does', async () => {
    const ids = await grimoire();

    expect(await idsOf(A, { order: 'UPDATED_DESC', query: 'HÉARTH' })).toEqual(
      [ids.hearth, ids.calm].sort(),
    );
  });

  it('keeps the spells in every chosen category, or in any with the any mode', async () => {
    const ids = await grimoire();
    const [cleansing, protection] = await Promise.all([
      categoryId('Cleansing'),
      categoryId('Protection'),
    ]);
    const both = [cleansing, protection];

    expect(await idsOf(A, { order: 'UPDATED_DESC', categoryIds: [cleansing] })).toEqual(
      [ids.calm, ids.birch].sort(),
    );
    expect(await idsOf(A, { order: 'UPDATED_DESC', categoryIds: both })).toEqual([ids.birch]);
    expect(
      await idsOf(A, { order: 'UPDATED_DESC', categoryIds: both, categoryMode: 'any' }),
    ).toEqual([ids.hearth, ids.calm, ids.birch].sort());
    // The precondition for the count: B's private spell is in both, and B counts it.
    expect(await countOf(B, { order: 'UPDATED_DESC', categoryIds: both })).toBe(2);
    expect(await countOf(A, { order: 'UPDATED_DESC', categoryIds: both })).toBe(1);
  });

  it('combines the search with the category and status filters rather than replacing them', async () => {
    const ids = await grimoire();
    await sql`update spells set status = 'complete' where id = ${ids.calm}`;
    const cleansing = await categoryId('Cleansing');

    expect(
      await idsOf(A, { order: 'UPDATED_DESC', query: 'hearth', categoryIds: [cleansing] }),
    ).toEqual([ids.calm]);
    expect(await idsOf(A, { order: 'UPDATED_DESC', query: 'hearth', status: 'draft' })).toEqual([
      ids.hearth,
    ]);
    expect(
      await countOf(A, {
        order: 'UPDATED_DESC',
        query: 'hearth',
        categoryIds: [cleansing],
        status: 'draft',
      }),
    ).toBe(0);
  });

  it('counts the spells before a cursor, as a numbered pager reads them', async () => {
    await grimoire();
    const membership = await proofFor(A);
    const query: GrimoireQuery = { order: 'TITLE_ASC' };
    const [, second] = await findGrimoirePage(membership, FIRST_PAGE, query);

    expect(await findGrimoireCount(membership, query, second.cursor)).toEqual({
      totalCount: 3,
      countBefore: 1,
    });
  });

  const categoryCountsOf = async (user: User, query: GrimoireQuery) =>
    Object.fromEntries(
      (await findGrimoireCategoryCounts(await proofFor(user), query)).map(({ value, count }) => [
        value,
        count,
      ]),
    );

  it('counts the spells in each category the reader can read, and never another member’s private one', async () => {
    await grimoire();
    const [cleansing, protection] = await Promise.all([
      categoryId('Cleansing'),
      categoryId('Protection'),
    ]);
    // The precondition: B's private spell carries both categories, and B counts it.
    expect(await categoryCountsOf(B, { order: 'UPDATED_DESC' })).toEqual({
      [cleansing]: 3,
      [protection]: 3,
    });

    expect(await categoryCountsOf(A, { order: 'UPDATED_DESC' })).toEqual({
      [cleansing]: 2,
      [protection]: 2,
    });
  });

  it('counts each category under the tab’s status and the search', async () => {
    const ids = await grimoire();
    await sql`update spells set status = 'complete' where id = ${ids.calm}`;
    const [cleansing, protection] = await Promise.all([
      categoryId('Cleansing'),
      categoryId('Protection'),
    ]);

    expect(await categoryCountsOf(A, { order: 'UPDATED_DESC', query: 'hearth' })).toEqual({
      [cleansing]: 1,
      [protection]: 1,
    });
    expect(
      await categoryCountsOf(A, { order: 'UPDATED_DESC', query: 'hearth', status: 'complete' }),
    ).toEqual({ [cleansing]: 1 });
  });

  it('keeps the chosen categories in force under all, and sets them aside under any', async () => {
    await grimoire();
    const [cleansing, protection] = await Promise.all([
      categoryId('Cleansing'),
      categoryId('Protection'),
    ]);
    const chosen: GrimoireQuery = { order: 'UPDATED_DESC', categoryIds: [cleansing] };

    expect(await categoryCountsOf(A, chosen)).toEqual({ [cleansing]: 2, [protection]: 1 });
    expect(await categoryCountsOf(A, { ...chosen, categoryMode: 'any' })).toEqual({
      [cleansing]: 2,
      [protection]: 2,
    });
  });
});

describe('the grimoire facets', () => {
  const made = (
    author: User,
    title: string,
    fields: Partial<Parameters<typeof makeSpell>[0]>,
    workspaceId: string = WORKSPACE_W_ID,
  ): Promise<string> =>
    insertSpell(
      sql,
      makeSpell({ title, workspaceId, steps: [{ body: 'Stir.' }], ...fields }),
      author.id,
    );

  const NEWEST: GrimoireQuery = { order: 'UPDATED_DESC' };

  const facetsOf = async (user: User, query: GrimoireQuery = NEWEST) => {
    const counts = await findGrimoireFacetCounts(await proofFor(user), query);
    const byValue = (rows: { value: string; count: number }[]) =>
      Object.fromEntries(rows.map(({ value, count }) => [value, count]));
    return {
      moonPhases: byValue(counts.moonPhases),
      daysOfWeek: byValue(counts.daysOfWeek),
      visibilities: byValue(counts.visibilities),
      makers: byValue(counts.makers),
    };
  };

  const titlesOf = async (user: User, query: GrimoireQuery) =>
    (await findGrimoirePage(await proofFor(user), FIRST_PAGE, query))
      .map(({ node }) => node.title)
      .sort();

  it('folds a moon phase and a day by trim and case, names the group by its most-used spelling, and skips blanks', async () => {
    await made(A, 'One', { moonPhase: 'Full Moon', dayOfWeek: 'Friday' });
    await made(A, 'Two', { moonPhase: ' full moon ', dayOfWeek: 'FRIDAY' });
    await made(B, 'Three', { moonPhase: 'Full Moon', dayOfWeek: 'friday' });
    await made(B, 'Four', { moonPhase: '  ', dayOfWeek: null });

    const { moonPhases, daysOfWeek } = await facetsOf(A);

    expect(moonPhases).toEqual({ 'Full Moon': 3 });
    expect(Object.values(daysOfWeek)).toEqual([3]);
    expect(await titlesOf(A, { ...NEWEST, moonPhases: ['FULL moon'] })).toEqual([
      'One',
      'Three',
      'Two',
    ]);
  });

  it('never suggests, counts or lists another member’s private spell', async () => {
    await made(B, 'Shared', {
      moonPhase: 'Full Moon',
      dayOfWeek: 'Friday',
      visibility: 'workspace',
    });
    await made(B, 'Hidden', {
      moonPhase: 'Waning Crescent',
      dayOfWeek: 'Monday',
      visibility: 'private',
    });
    // The precondition: B's private spell carries the values, and B is offered them.
    expect(await facetsOf(B)).toMatchObject({
      moonPhases: { 'Full Moon': 1, 'Waning Crescent': 1 },
      daysOfWeek: { Friday: 1, Monday: 1 },
      visibilities: { private: 1, workspace: 1 },
    });

    expect(await facetsOf(A)).toEqual({
      moonPhases: { 'Full Moon': 1 },
      daysOfWeek: { Friday: 1 },
      visibilities: { workspace: 1 },
      makers: { [B.id]: 1 },
    });
    // Direct: asking for the private spell's own values lists nothing for A, and it for B.
    expect(await titlesOf(A, { ...NEWEST, moonPhases: ['Waning Crescent'] })).toEqual([]);
    expect(await titlesOf(A, { ...NEWEST, visibilities: ['private'] })).toEqual([]);
    expect(await titlesOf(B, { ...NEWEST, visibilities: ['private'] })).toEqual(['Hidden']);
  });

  it('counts a viewer’s Private as their own private spells only', async () => {
    await made(A, 'Mine', { visibility: 'private' });
    await made(B, 'Theirs', { visibility: 'private' });
    await made(B, 'Ours', { visibility: 'workspace' });

    expect((await facetsOf(A)).visibilities).toEqual({ private: 1, workspace: 1 });
    expect((await facetsOf(B)).visibilities).toEqual({ private: 1, workspace: 1 });
    expect(await titlesOf(A, { ...NEWEST, visibilities: ['private'] })).toEqual(['Mine']);
  });

  it('ORs the picks within a facet and ANDs the facets, each facet’s counts dropping its own picks', async () => {
    await made(A, 'FullFri', { moonPhase: 'Full Moon', dayOfWeek: 'Friday' });
    await made(A, 'FullMon', { moonPhase: 'Full Moon', dayOfWeek: 'Monday' });
    await made(A, 'NewFri', { moonPhase: 'New Moon', dayOfWeek: 'Friday' });
    await made(A, 'NewMon', { moonPhase: 'New Moon', dayOfWeek: 'Monday' });

    expect(
      await titlesOf(A, {
        ...NEWEST,
        moonPhases: ['Full Moon', 'New Moon'],
        daysOfWeek: ['Friday'],
      }),
    ).toEqual(['FullFri', 'NewFri']);

    const counts = await facetsOf(A, {
      ...NEWEST,
      moonPhases: ['Full Moon'],
      daysOfWeek: ['Friday'],
    });
    expect(counts.moonPhases).toEqual({ 'Full Moon': 1, 'New Moon': 1 });
    expect(counts.daysOfWeek).toEqual({ Friday: 1, Monday: 1 });
    expect(counts.visibilities).toEqual({ workspace: 1 });
  });

  it('keeps the status and the search in force in every facet’s counts', async () => {
    await made(A, 'Hearth Working', { moonPhase: 'Full Moon', status: 'complete' });
    await made(A, 'Hearth Draft', { moonPhase: 'New Moon', status: 'draft' });
    await made(A, 'Unrelated', { moonPhase: 'Waxing Moon', status: 'complete' });

    expect(
      (await facetsOf(A, { ...NEWEST, status: 'complete', query: 'hearth' })).moonPhases,
    ).toEqual({
      'Full Moon': 1,
    });
  });

  it('filters by the maker, not the last editor, and a pick of a stranger lists nothing', async () => {
    const id = await made(A, 'By A', {});
    await made(B, 'By B', {});
    await sql`update spells set updated_by = ${B.id} where id = ${id}`;

    expect(await titlesOf(A, { ...NEWEST, makerIds: [A.id] })).toEqual(['By A']);
    expect(await titlesOf(A, { ...NEWEST, makerIds: [B.id] })).toEqual(['By B']);
    expect((await facetsOf(A)).makers).toEqual({ [A.id]: 1, [B.id]: 1 });
    // D sits in X only, and made a spell there: a pick of D in W lists nothing.
    await made(D, 'In X', {}, WORKSPACE_X_ID);
    expect(await titlesOf(A, { ...NEWEST, makerIds: [D.id] })).toEqual([]);
  });

  it('offers a maker who no longer holds a seat, since it reads spells and not seats', async () => {
    await made(B, 'Left Behind', {});
    await sql`update workspace_members set deleted_at = now() where user_id = ${B.id} and workspace_id = ${WORKSPACE_W_ID}`;

    expect((await facetsOf(A)).makers).toEqual({ [B.id]: 1 });
  });

  it('suggests and counts nothing from another coven', async () => {
    await made(
      D,
      'In X',
      { moonPhase: 'Blood Moon', dayOfWeek: 'Sunday', visibility: 'workspace' },
      WORKSPACE_X_ID,
    );
    await made(B, 'In W', { moonPhase: 'Full Moon' });
    // The precondition: X's own member is offered the value.

    const counts = await findGrimoireFacetCounts(await proofFor(D, WORKSPACE_X_ID), NEWEST);
    expect(counts.moonPhases).toEqual([{ value: 'Blood Moon', count: 1 }]);
    const inW = await facetsOf(A);
    expect(inW.moonPhases).toEqual({ 'Full Moon': 1 });
    expect(inW.daysOfWeek).toEqual({});
    expect(inW.makers).toEqual({ [B.id]: 1 });
  });
});

// Each picker has its own list of picks: ANDed across pickers, ORed within one. A compendium deity is its slug and a typed deity is `typed:<name>`.
describe('the grimoire correspondence pickers', () => {
  // A facets test above removes B's seat, and the database lives for the whole file.
  beforeEach(async () => {
    await sql`
      update workspace_members set deleted_at = null, deleted_by = null
      where user_id = ${B.id} and workspace_id = ${WORKSPACE_W_ID}`;
  });

  // Ingredients outlive the spells truncate, so each takes a fresh invented name.
  let made = 0;
  const herb = (
    fields: Overrides<IngredientFixture>,
    author: User = A,
    workspaceId: string = WORKSPACE_W_ID,
  ): Promise<string> =>
    insertIngredient(
      sql,
      makeIngredient({
        workspaceId,
        nomenclature: 'none',
        name: `Testwort ${++made}`,
        variants: [makeVariant({ form: 'Root' })],
        ...fields,
      }),
      author.id,
    );

  const spellOf = (
    author: User,
    title: string,
    ingredientIds: string[],
    fields: Partial<Parameters<typeof makeSpell>[0]> = {},
    workspaceId: string = WORKSPACE_W_ID,
  ): Promise<string> =>
    insertSpell(
      sql,
      makeSpell({
        title,
        workspaceId,
        visibility: 'workspace',
        steps: ingredientIds.map((ingredientId) => ({ ingredientId })),
        ...fields,
      }),
      author.id,
    );

  const NEWEST: GrimoireQuery = { order: 'UPDATED_DESC' };

  const facetsOf = async (
    user: User,
    query: GrimoireQuery = NEWEST,
    workspaceId: string = WORKSPACE_W_ID,
  ) => {
    const counts = await findGrimoireFacetCounts(await proofFor(user, workspaceId), query);
    const byValue = (rows: readonly { value: string; count: number }[] = []) =>
      Object.fromEntries(rows.map(({ value, count }) => [value, count]));
    return {
      celestialBodies: byValue(counts.celestialBodies),
      zodiacSigns: byValue(counts.zodiacSigns),
      deities: byValue(counts.deities),
      elements: byValue(counts.elements),
      colors: byValue(counts.colors),
      moonPhases: byValue(counts.moonPhases),
    };
  };

  const titlesOf = async (user: User, query: GrimoireQuery, workspaceId: string = WORKSPACE_W_ID) =>
    (await findGrimoirePage(await proofFor(user, workspaceId), FIRST_PAGE, query))
      .map(({ node }) => node.title)
      .sort();

  const countOf = async (user: User, query: GrimoireQuery, workspaceId: string = WORKSPACE_W_ID) =>
    (await findGrimoireCount(await proofFor(user, workspaceId), query, undefined)).totalCount;

  type Picker = 'celestialBodies' | 'zodiacSigns' | 'deities' | 'elements' | 'colors';
  const picking = (picker: Picker, ...values: string[]): GrimoireQuery => ({
    ...NEWEST,
    [picker]: values,
  });

  it('counts every value of a step’s ingredient and of the form the step names, each in its own picker, and none of a form it does not name', async () => {
    const root = await herb({
      elements: ['fire'],
      celestialBodies: ['Testmoon'],
      zodiacSigns: ['Testaries'],
      colors: ['Testred'],
      deities: ['Testmars'],
      variants: [makeVariant({ form: 'Root', elements: ['water'] })],
    });
    await spellOf(A, 'Named', [root]);
    // Added after the step was written, so the step names the Root and not this form.
    await insertVariant(sql, root, makeVariant({ form: 'Leaf', colors: ['Testgreen'] }), A.id);

    const facets = await facetsOf(A);
    expect(facets.elements).toEqual({ fire: 1, water: 1 });
    expect(facets.celestialBodies).toEqual({ Testmoon: 1 });
    expect(facets.zodiacSigns).toEqual({ Testaries: 1 });
    expect(facets.colors).toEqual({ Testred: 1 });
    expect(facets.deities).toEqual({ 'typed:Testmars': 1 });
    expect(await titlesOf(A, picking('elements', 'water'))).toEqual(['Named']);
    expect(await titlesOf(A, picking('celestialBodies', 'Testmoon'))).toEqual(['Named']);
    expect(await titlesOf(A, picking('zodiacSigns', 'Testaries'))).toEqual(['Named']);
    expect(await titlesOf(A, picking('deities', 'typed:Testmars'))).toEqual(['Named']);
    expect(await titlesOf(A, picking('colors', 'Testred'))).toEqual(['Named']);
    expect(await titlesOf(A, picking('colors', 'Testgreen'))).toEqual([]);
  });

  it('still counts and lists by an ingredient that has been removed, as the spell’s page does', async () => {
    const gone = await herb({ elements: ['earth'] });
    await spellOf(A, 'Kept', [gone]);
    await sql`update ingredients set deleted_at = now(), deleted_by = ${A.id} where id = ${gone}`;

    expect((await facetsOf(A)).elements).toEqual({ earth: 1 });
    expect(await titlesOf(A, picking('elements', 'earth'))).toEqual(['Kept']);
  });

  it('compares values trimmed and ignoring capitals, counting a spell once however many of its ingredients hold the value', async () => {
    const plain = await herb({ colors: ['Testblue'] });
    const padded = await herb({ colors: [' testblue '] });
    const loud = await herb({ colors: ['TESTBLUE'] });
    await spellOf(A, 'Both', [plain, padded]);
    await spellOf(A, 'Plain', [plain]);
    await spellOf(A, 'Loud', [loud]);

    const { colors } = await facetsOf(A);
    expect(Object.keys(colors)).toHaveLength(1);
    expect(Object.keys(colors)[0]).toMatch(/^testblue$/i);
    expect(Object.values(colors)).toEqual([3]);
    expect(await titlesOf(A, picking('colors', ' TestBlue '))).toEqual(['Both', 'Loud', 'Plain']);
  });

  it('keeps a celestial body and a deity of the same name apart, each in its own picker', async () => {
    const planet = await herb({ celestialBodies: ['Testmars'] });
    const god = await herb({ deities: ['Testmars'] });
    await spellOf(A, 'Planet', [planet]);
    await spellOf(A, 'God', [god]);

    const facets = await facetsOf(A);
    expect(facets.celestialBodies).toEqual({ Testmars: 1 });
    expect(facets.deities).toEqual({ 'typed:Testmars': 1 });
    expect(await titlesOf(A, picking('deities', 'typed:Testmars'))).toEqual(['God']);
    expect(await titlesOf(A, picking('celestialBodies', 'Testmars'))).toEqual(['Planet']);
  });

  it('keeps a deity linked to the compendium apart by its tradition, as its slug, and a typed deity of the same name apart from both', async () => {
    const greek = await insertDeity(sql, 'Testhecate', 'Testgreek', A.id);
    const roman = await insertDeity(sql, 'Testhecate', 'Testroman', A.id);
    const greekHerb = await herb({});
    await insertDeityLink(sql, greekHerb, greek.id, 0, A.id);
    const romanHerb = await herb({});
    await insertDeityLink(sql, romanHerb, roman.id, 0, A.id);
    const typedHerb = await herb({ deities: ['Testhecate'] });
    await spellOf(A, 'Greek', [greekHerb]);
    await spellOf(A, 'Roman', [romanHerb]);
    await spellOf(A, 'Typed', [typedHerb]);

    expect(greek.slug).toBe('testhecate-testgreek');
    expect((await facetsOf(A)).deities).toEqual({
      'testhecate-testgreek': 1,
      'testhecate-testroman': 1,
      'typed:Testhecate': 1,
    });
    // A linked deity's row carries its name and tradition, which its slug cannot give back; a typed one has no tradition.
    const rows = (await findGrimoireFacetCounts(await proofFor(A, WORKSPACE_W_ID), NEWEST)).deities;
    expect(
      Object.fromEntries(
        (rows ?? []).map(({ value, name, tradition }) => [value, { name, tradition }]),
      ),
    ).toEqual({
      'testhecate-testgreek': { name: 'Testhecate', tradition: 'Testgreek' },
      'testhecate-testroman': { name: 'Testhecate', tradition: 'Testroman' },
      'typed:Testhecate': { name: 'Testhecate', tradition: undefined },
    });
    expect(await titlesOf(A, picking('deities', 'testhecate-testgreek'))).toEqual(['Greek']);
    expect(await titlesOf(A, picking('deities', 'testhecate-testroman'))).toEqual(['Roman']);
    expect(await countOf(A, picking('deities', 'testhecate-testroman'))).toBe(1);
    // A typed pick matches typed names trimmed and ignoring capitals, never a linked deity of that name.
    expect(await titlesOf(A, picking('deities', 'typed: TESTHECATE '))).toEqual(['Typed']);
    expect(await countOf(A, picking('deities', 'typed:testhecate'))).toBe(1);
  });

  it('reads a link to a removed deity as the typed name its row keeps, beside a typed deity of that name', async () => {
    const gone = await insertDeity(sql, 'Testselene', 'Testgreek', A.id);
    const linked = await herb({});
    await insertDeityLink(sql, linked, gone.id, 0, A.id);
    const typed = await herb({ deities: ['Testselene'] });
    await spellOf(A, 'Linked', [linked]);
    await spellOf(A, 'Typed', [typed]);
    await sql`update deities set deleted_at = now(), deleted_by = ${A.id} where id = ${gone.id}`;

    expect((await facetsOf(A)).deities).toEqual({ 'typed:Testselene': 2 });
    expect(await titlesOf(A, picking('deities', 'typed:Testselene'))).toEqual(['Linked', 'Typed']);
    expect(await titlesOf(A, picking('deities', 'testselene-testgreek'))).toEqual([]);
  });

  it('ORs the picks within one picker and ANDs them with the search, the status, a category and another facet', async () => {
    const fire = await herb({ elements: ['fire'] });
    const water = await herb({ elements: ['water'] });
    const earth = await herb({ elements: ['earth'] });
    await spellOf(A, 'Fire Full', [fire], {
      moonPhase: 'Full Moon',
      status: 'complete',
      categories: ['Protection'],
    });
    await spellOf(A, 'Water Full', [water], { moonPhase: 'Full Moon', status: 'complete' });
    await spellOf(A, 'Earth Full', [earth], { moonPhase: 'Full Moon', status: 'complete' });
    await spellOf(A, 'Fire New', [fire], { moonPhase: 'New Moon', status: 'draft' });

    expect(await titlesOf(A, picking('elements', 'fire', 'water'))).toEqual([
      'Fire Full',
      'Fire New',
      'Water Full',
    ]);
    expect(
      await titlesOf(A, { ...picking('elements', 'fire', 'water'), moonPhases: ['Full Moon'] }),
    ).toEqual(['Fire Full', 'Water Full']);
    expect(await titlesOf(A, { ...picking('elements', 'fire'), status: 'draft' })).toEqual([
      'Fire New',
    ]);
    expect(await titlesOf(A, { ...picking('elements', 'fire'), query: 'full' })).toEqual([
      'Fire Full',
    ]);
    const [protection] = await sql<{ id: string }[]>`
      select id from categories where name = 'Protection' and deleted_at is null`;
    expect(
      await titlesOf(A, {
        ...picking('elements', 'fire', 'water'),
        categoryIds: [protection.id],
      }),
    ).toEqual(['Fire Full']);
    expect(await countOf(A, picking('elements', 'fire', 'water'))).toBe(3);

    // A picker's counts drop its own picks and keep every other filter.
    const counts = await facetsOf(A, { ...picking('elements', 'fire'), moonPhases: ['Full Moon'] });
    expect(counts.elements).toEqual({ earth: 1, fire: 1, water: 1 });
    expect(counts.moonPhases).toEqual({ 'Full Moon': 1, 'New Moon': 1 });
    expect((await facetsOf(A, { ...NEWEST, status: 'draft' })).elements).toEqual({ fire: 1 });
  });

  it('ANDs the picks of different pickers, each picker’s counts keeping the other’s picks and dropping its own', async () => {
    const fireMoon = await herb({ elements: ['fire'], celestialBodies: ['Testmoon'] });
    const fireSun = await herb({ elements: ['fire'], celestialBodies: ['Testsun'] });
    const waterMoon = await herb({ elements: ['water'], celestialBodies: ['Testmoon'] });
    await spellOf(A, 'Fire Moon', [fireMoon]);
    await spellOf(A, 'Fire Sun', [fireSun]);
    await spellOf(A, 'Water Moon', [waterMoon]);

    // The precondition: each pick alone leaves two spells, so only an AND leaves one.
    expect(await titlesOf(A, picking('elements', 'fire'))).toEqual(['Fire Moon', 'Fire Sun']);
    expect(await titlesOf(A, picking('celestialBodies', 'Testmoon'))).toEqual([
      'Fire Moon',
      'Water Moon',
    ]);
    const both: GrimoireQuery = { ...NEWEST, elements: ['fire'], celestialBodies: ['Testmoon'] };
    expect(await titlesOf(A, both)).toEqual(['Fire Moon']);
    expect(await countOf(A, both)).toBe(1);
    // Within a picker the second pick still widens: fire or water, under the moon.
    expect(await titlesOf(A, { ...both, elements: ['fire', 'water'] })).toEqual([
      'Fire Moon',
      'Water Moon',
    ]);

    const counts = await facetsOf(A, both);
    // Elements count under the moon pick only; celestial bodies under the fire pick only.
    expect(counts.elements).toEqual({ fire: 1, water: 1 });
    expect(counts.celestialBodies).toEqual({ Testmoon: 1, Testsun: 1 });
  });

  it('never counts or lists another member’s private spell, nor another coven’s', async () => {
    const shared = await herb({ elements: ['fire'] });
    const secret = await herb({ elements: ['water'] });
    await spellOf(B, 'Shared', [shared]);
    const hidden = await spellOf(B, 'Hidden', [secret], { visibility: 'private' });
    const away = await herb({ elements: ['spirit'] }, D, WORKSPACE_X_ID);
    await spellOf(D, 'Away', [away], {}, WORKSPACE_X_ID);

    // The preconditions: the private spell sits in A's coven, is B's, holds water, and B is counted and listed it.
    const [row] = await sql`
      select workspace_id, created_by, visibility from spells where id = ${hidden}`;
    expect({ ...row }).toEqual({
      workspace_id: WORKSPACE_W_ID,
      created_by: B.id,
      visibility: 'private',
    });
    expect((await facetsOf(B)).elements).toEqual({ fire: 1, water: 1 });
    expect(await titlesOf(B, picking('elements', 'water'))).toEqual(['Hidden']);
    expect(await countOf(B, picking('elements', 'water'))).toBe(1);
    expect(await titlesOf(D, picking('elements', 'spirit'), WORKSPACE_X_ID)).toEqual(['Away']);

    expect((await facetsOf(A)).elements).toEqual({ fire: 1 });
    expect(await titlesOf(A, picking('elements', 'water'))).toEqual([]);
    expect(await countOf(A, picking('elements', 'water'))).toBe(0);
    expect(await titlesOf(A, picking('elements', 'spirit'))).toEqual([]);
  });
});
