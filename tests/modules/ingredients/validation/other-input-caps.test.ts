import { describe, expect, it } from 'vitest';
import {
  LIST_ITEM_MAX_LENGTH,
  SEARCH_TEXT_MAX_LENGTH,
  TEXT_LIST_LIMIT,
  TEXT_MAX_LENGTH,
  TITLE_MAX_LENGTH,
} from '@/lib/text-limits';
import { FILTER_LIST_LIMIT } from '@/modules/ingredients/validation/limits';
import {
  CompendiumFilter,
  WorkspaceIngredientFilter,
} from '@/modules/ingredients/validation/compendium-filter';
import { CupboardEntryInput } from '@/modules/ingredients/validation/cupboard-entry';
import { ReferenceInput } from '@/modules/ingredients/validation/reference';
import { StockInput } from '@/modules/ingredients/validation/stock';
import {
  distinctTexts,
  expectCap,
  rowIds,
  searchTextOf,
  textOf,
} from '../../../support/input-caps';

describe('a cupboard entry', () => {
  it.each([
    ['label', TITLE_MAX_LENGTH],
    ['description', TEXT_MAX_LENGTH],
    ['safetyNotes', TEXT_MAX_LENGTH],
  ])('caps its %s at its limit', (field, limit) => {
    expectCap(CupboardEntryInput, (length) => ({ [field]: textOf(length) }), limit, [field]);
  });

  it.each(['celestialBodies', 'zodiacSigns', 'colors'])(
    'caps how many %s it lists, and the length of each',
    (field) => {
      expectCap(
        CupboardEntryInput,
        (count) => ({ [field]: distinctTexts(count) }),
        TEXT_LIST_LIMIT,
        [field],
      );
      expectCap(
        CupboardEntryInput,
        (length) => ({ [field]: ['Hedgeleaf', textOf(length)] }),
        LIST_ITEM_MAX_LENGTH,
        [field, 1],
      );
    },
  );
});

describe('a jar', () => {
  it('caps where it came from', () => {
    expectCap(StockInput, (length) => ({ source: textOf(length) }), TEXT_MAX_LENGTH, ['source']);
  });
});

describe('a reference', () => {
  // An article: it needs a container, and takes a volume and an issue only as numbers.
  const base = { kind: 'article', title: 'Testwort Studies', container: 'Testwort Journal' };
  const ADDRESS = 'https://example.com/';
  const YEAR = '1985 ';

  /** Text of `length` characters that still passes the field's own format check. */
  const valueOf: Record<string, (length: number) => string> = {
    volume: (length) => '1'.repeat(length),
    issue: (length) => '1'.repeat(length),
    pages: (length) => '1'.repeat(length),
    published: (length) => YEAR + textOf(length - YEAR.length),
    url: (length) => ADDRESS + textOf(length - ADDRESS.length),
  };

  it('caps its title at the names cap', () => {
    expectCap(ReferenceInput, (length) => ({ ...base, title: textOf(length) }), TITLE_MAX_LENGTH, [
      'title',
    ]);
  });

  // `modified` and `accessed` are days, refused at any length but ten.
  it.each([
    'authors',
    'container',
    'contributors',
    'edition',
    'volume',
    'issue',
    'series',
    'place',
    'publisher',
    'published',
    'pages',
    'host',
    'url',
    'note',
  ])('caps its %s at the default cap', (field) => {
    const value = valueOf[field] ?? textOf;
    expectCap(ReferenceInput, (length) => ({ ...base, [field]: value(length) }), TEXT_MAX_LENGTH, [
      field,
    ]);
  });
});

describe.each([
  { list: "the compendium's", schema: CompendiumFilter },
  { list: "a coven's ingredient", schema: WorkspaceIngredientFilter },
])('$list filter', ({ schema }) => {
  it.each(['forms', 'zodiacSigns', 'celestialBodies'])('caps how many %s it takes', (field) => {
    expectCap(schema, (count) => ({ [field]: distinctTexts(count) }), FILTER_LIST_LIMIT, [field]);
  });

  it.each(['categoryIds', 'deityIds'])('caps how many %s it takes', (field) => {
    expectCap(schema, (count) => ({ [field]: rowIds(count) }), FILTER_LIST_LIMIT, [field]);
  });

  it('caps its search text', () => {
    expectCap(schema, (length) => ({ query: textOf(length) }), SEARCH_TEXT_MAX_LENGTH, ['query']);
  });

  it('counts quoted phrases and exclusions toward the search text cap', () => {
    // Precondition: the text holds a quoted phrase and an exclusion.
    expect(searchTextOf(SEARCH_TEXT_MAX_LENGTH + 1)).toMatch(/"[^"]+" -\p{L}/u);
    expectCap(schema, (length) => ({ query: searchTextOf(length) }), SEARCH_TEXT_MAX_LENGTH, [
      'query',
    ]);
  });
});
