import { and, eq, inArray, isNotNull, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { fold as foldText } from '../../lib/text';
import { spellCategories } from '../../modules/grimoire/schema/spell-categories';
import { spells } from '../../modules/grimoire/schema/spells';
import { categories } from '../../modules/vocabulary/schema/categories';
import type { Membership } from '@/modules/coven';
import type { Cursor, PageCount, PageEntry, PageRequest } from '../../lib/types';
import { findPageCountInReadableSpells, findPageInReadableSpells } from './finders';
import {
  categoryArms as categoryArmsFor,
  categoryFacetJoins,
  withoutChosenIfAny,
} from './category-arms';
import {
  CORRESPONDENCE_PICKERS,
  correspondenceArms,
  correspondencePairs,
} from './spell-correspondences';
import { newestFirst, scopedTo } from './predicates';
import { selectFrom } from './select';
import { readableSpells, visibilityIn, visibilityText } from './spells';
import type {
  AggregateJoin,
  DeityFacetCount,
  FacetCount,
  GrimoireFacetCounts,
  GrimoireQuery,
  ListOrder,
  SortPart,
  WeightedSearch,
} from './types';
import { weightedSearch } from './weighted-search';
import type { TextColumn } from './types';

// The grimoire list's read, apart from `spells.ts` so `finders.ts` and this file do not import each other.

/**
 * The grimoire's orders, each a cursor key the page's id follows. Every part is NOT NULL, as the cursor compares the key as one
 * row value, so `TITLE_ASC` sorts on "untitled" first (a draft may have no title), then the title read as empty if null.
 */
const GRIMOIRE_ORDER: Record<GrimoireQuery['order'], readonly SortPart[]> = {
  UPDATED_DESC: [newestFirst(spells.updatedAt)],
  CREATED_DESC: [newestFirst(spells.createdAt)],
  TITLE_ASC: [
    { expression: sql`(${spells.title} is null)`, type: 'boolean' },
    { expression: sql`coalesce(${spells.title}, '')`, type: 'text' },
  ],
};

/**
 * How much a match in each field counts towards a search's rank, as `SEARCH_WEIGHTS` does for an ingredient: a title
 * match ranks above an equally close intent match.
 */
const GRIMOIRE_SEARCH_WEIGHTS = { title: 1, intent: 0.5 } as const;

/**
 * Title or intent holds the search as a word or part of one, accents and case set aside, ranked as the ingredient search
 * is (`weightedSearch`): one arm per field over this coven's spells. A null field matches nothing; blank means no search.
 */
function searchMatch(membership: Membership, text: string | undefined): WeightedSearch | undefined {
  const trimmed = text?.trim();
  if (!trimmed) return undefined;
  const candidate = alias(spells, 'candidate');
  const from = sql`${spells} as ${candidate}`;
  const live = scopedTo(membership, candidate);
  return weightedSearch(
    trimmed,
    [
      {
        id: candidate.id,
        text: candidate.title,
        weight: GRIMOIRE_SEARCH_WEIGHTS.title,
        from,
        live,
      },
      {
        id: candidate.id,
        text: candidate.intent,
        weight: GRIMOIRE_SEARCH_WEIGHTS.intent,
        from,
        live,
      },
    ],
    spells.id,
  );
}

/**
 * The order a query reads under: the asked-for one, or with a search best match first (`[-rank, position]`) with the
 * asked-for order breaking ties, so a page and its count read the same rows. A search holds a `<%` match, so its read is
 * flagged `wordMatch` and runs under its own threshold (`select.ts`).
 */
function orderOf(query: GrimoireQuery, match: WeightedSearch | undefined): ListOrder {
  if (!match) return { sort: GRIMOIRE_ORDER[query.order] };
  return {
    sort: [
      { expression: sql`-${match.score}`, type: 'real' },
      { expression: match.position, type: 'integer' },
      ...GRIMOIRE_ORDER[query.order],
    ],
    wordMatch: true,
    join: match.join,
  };
}

const categoryArms = ({ categoryIds = [], categoryMode = 'all' }: GrimoireQuery): SQL[] =>
  categoryArmsFor(
    {
      table: spellCategories,
      owner: spellCategories.spellId,
      category: spellCategories.categoryId,
      outer: spells.id,
    },
    categoryIds,
    categoryMode,
  );

const folded = (column: TextColumn) => sql<string>`lower(btrim(${column}))`;

function textArm(column: TextColumn, values: readonly string[] | undefined): SQL[] {
  if (!values || values.length === 0) return [];
  return [inArray(folded(column), values.map(foldText))];
}

/**
 * Everything a query narrows by besides the search, ANDed in SQL (rule 7); the picks within a facet are alternatives.
 * The search narrows through its join.
 */
function whereOf(membership: Membership, query: GrimoireQuery): SQL | undefined {
  return and(
    query.status === undefined ? undefined : eq(spells.status, query.status),
    ...categoryArms(query),
    ...textArm(spells.moonPhase, query.moonPhases),
    ...textArm(spells.dayOfWeek, query.daysOfWeek),
    ...correspondenceArms(membership, query),
    query.visibilities?.length ? visibilityIn(query.visibilities) : undefined,
    query.makerIds?.length ? inArray(spells.createdBy, [...query.makerIds]) : undefined,
  );
}

// The order a page and its count both read, so the count's "before" matches the page's.
const listOrder = (membership: Membership, query: GrimoireQuery) =>
  orderOf(query, searchMatch(membership, query.query));

/**
 * One page of the coven's grimoire this member may read (shared spells and their own private ones) in the asked-for
 * order, through the cursor helper (rule 8), narrowed by status, search and categories.
 */
export function findGrimoirePage(
  membership: Membership,
  page: PageRequest,
  query: GrimoireQuery,
): Promise<PageEntry<typeof spells.$inferSelect>[]> {
  const order = listOrder(membership, query);
  return findPageInReadableSpells(membership, spells, order, page, whereOf(membership, query));
}

/**
 * How many spells `findGrimoirePage` would list under the same query, and
 * how many sit before `start`: the numbered pager's count, under the same
 * visibility rule, so a private spell never counts for another member.
 */
export function findGrimoireCount(
  membership: Membership,
  query: GrimoireQuery,
  start: Cursor | undefined,
): Promise<PageCount> {
  const order = listOrder(membership, query);
  return findPageCountInReadableSpells(
    membership,
    spells,
    order,
    start,
    whereOf(membership, query),
  );
}

/**
 * How many spells `findGrimoirePage` lists in each live category, in one grouped read under the same visibility rule, so
 * another member's private spell never counts. Under `all` the chosen categories stay in the query; under `any` they leave
 * it. A category no spell carries is absent, not zero.
 */
export function findGrimoireCategoryCounts(
  membership: Membership,
  query: GrimoireQuery,
): Promise<FacetCount[]> {
  const rest = withoutChosenIfAny(query);
  const match = searchMatch(membership, rest.query);
  const pair = alias(spellCategories, 'facet_pair');
  return selectFrom(spells, and(readableSpells(membership), whereOf(membership, rest)), {
    aggregate: {
      value: sql<string>`${categories.id}`,
      count: sql<number>`count(distinct ${spells.id})::int`,
    },
    over: { join: match?.join, wordMatch: match !== undefined },
    joins: categoryFacetJoins({
      table: pair,
      owner: pair.spellId,
      category: pair.categoryId,
      outer: spells.id,
    }),
    groupBy: [categories.id],
  });
}

/**
 * The counts behind the four grimoire facets, under the list's visibility rule, so
 * another member's private spell is never counted. Each facet leaves its own picks
 * out of its query; a value no readable spell carries is absent, not zero. (claude-docs/db/grimoire.md, "The four facets' counts")
 */
export async function findGrimoireFacetCounts(
  membership: Membership,
  query: GrimoireQuery,
): Promise<GrimoireFacetCounts> {
  const read = <TRow extends FacetCount = FacetCount>(
    drop: keyof GrimoireQuery,
    value: SQL<string>,
    groupBy: SQL,
    present?: SQL,
    joins?: AggregateJoin[],
    more?: Record<'name' | 'tradition', SQL<string | null>>,
  ): Promise<TRow[]> => {
    const rest: GrimoireQuery = { ...query, [drop]: undefined };
    const match = searchMatch(membership, rest.query);
    return selectFrom(spells, and(readableSpells(membership), whereOf(membership, rest), present), {
      aggregate: { value, count: sql<number>`count(distinct ${spells.id})::int`, ...more },
      over: { join: match?.join, wordMatch: match !== undefined },
      joins,
      groupBy: [groupBy],
    }) as Promise<TRow[]>;
  };
  // A picker counts the pairs of its own kind, each value once however many spells' steps hold it.
  const picker = (key: (typeof CORRESPONDENCE_PICKERS)[number][0], kind: string) =>
    read(key, sql<string>`mode() within group (order by corr.label)`, sql`corr.folded`, undefined, [
      {
        type: 'inner',
        source: sql`(${correspondencePairs(membership, sql`vals.kind = ${kind}`)}) as corr`,
        on: sql`corr.spell_id = ${spells.id}`,
      },
    ]);
  const deityPicker = () =>
    read<DeityFacetCount>(
      'deities',
      sql<string>`mode() within group (order by corr.label)`,
      sql`corr.folded`,
      undefined,
      [
        {
          type: 'inner',
          source: sql`(${correspondencePairs(membership, sql`vals.kind = 'deity'`)}) as corr`,
          on: sql`corr.spell_id = ${spells.id}`,
        },
      ],
      {
        name: sql<string | null>`mode() within group (order by corr.name)`,
        tradition: sql<string | null>`max(corr.tradition)`,
      },
    ).then((rows) =>
      rows.map(({ tradition, ...row }) => (tradition === null ? row : { ...row, tradition })),
    );
  const text = (column: TextColumn) =>
    [
      sql<string>`mode() within group (order by btrim(${column}))`,
      folded(column),
      and(isNotNull(column), sql`btrim(${column}) <> ''`),
    ] as const;
  const [
    moonPhases,
    daysOfWeek,
    visibilities,
    makers,
    celestialBodies,
    zodiacSigns,
    deities,
    elements,
    colors,
  ] = await Promise.all([
    read('moonPhases', ...text(spells.moonPhase)),
    read('daysOfWeek', ...text(spells.dayOfWeek)),
    read('visibilities', visibilityText, visibilityText),
    read('makerIds', sql<string>`${spells.createdBy}::text`, sql`${spells.createdBy}`),
    picker('celestialBodies', 'celestialBody'),
    picker('zodiacSigns', 'zodiacSign'),
    deityPicker(),
    picker('elements', 'element'),
    picker('colors', 'color'),
  ]);
  return {
    moonPhases,
    daysOfWeek,
    visibilities: visibilities as GrimoireFacetCounts['visibilities'],
    makers,
    celestialBodies,
    zodiacSigns,
    deities,
    elements,
    colors,
  };
}
