import { describe, expect, it } from 'vitest';
import { COMPENDIUM_PARAMS } from '@/components/CompendiumList/params';
import { GRIMOIRE_PARAMS } from '@/components/GrimoireList/params';

const EMPTY = {
  moonPhases: [],
  daysOfWeek: [],
  visibility: '' as const,
  makers: [],
  correspondences: [],
};
const MAKER = '00000000-0000-4000-8000-000000000001';
const PATH = '/coven/test-coven/grimoire';
const LOOKUPS = { categories: new Map([['protection', 'cat-1']]) };

describe('the grimoire parameter table', () => {
  it('is the compendium search text and category filter, then the five facets', () => {
    expect(Object.keys(GRIMOIRE_PARAMS.entries).sort()).toEqual(
      [
        'categories',
        'categoryMode',
        'correspondences',
        'daysOfWeek',
        'makers',
        'moonPhases',
        'query',
        'visibility',
      ].sort(),
    );
    for (const key of ['query', 'categories', 'categoryMode'] as const) {
      expect(GRIMOIRE_PARAMS.entries[key]).toBe(COMPENDIUM_PARAMS.entries[key]);
    }
  });

  it('reads no status from the address, which the tab sets', () => {
    expect(GRIMOIRE_PARAMS.read({ status: 'draft', forms: 'Oil' })).toEqual(
      GRIMOIRE_PARAMS.read({}),
    );
  });

  it('round-trips a search and a category through the address', () => {
    const href = GRIMOIRE_PARAMS.href(PATH, {
      query: 'hearth',
      categories: ['protection'],
      categoryMode: 'any',
    });
    const filter = GRIMOIRE_PARAMS.read(
      Object.fromEntries(new URL(`http://x${href}`).searchParams),
    );
    expect(filter).toEqual({
      query: 'hearth',
      categories: ['protection'],
      categoryMode: 'any',
      ...EMPTY,
    });
  });

  it('becomes the grimoire query variables, the category slugs as ids', () => {
    const filter = {
      query: 'hearth',
      categories: ['protection'],
      categoryMode: 'any' as const,
      ...EMPTY,
    };
    expect(GRIMOIRE_PARAMS.variables(filter, LOOKUPS)).toEqual({
      query: 'hearth',
      categoryIds: ['cat-1'],
      categoryMode: 'any',
    });
  });

  it("round-trips the four facets, and becomes the service's filter fields", () => {
    const filter = {
      query: '',
      categories: [],
      categoryMode: 'all' as const,
      moonPhases: ['Waxing Crescent'],
      daysOfWeek: ['Friday', 'Monday'],
      visibility: 'private' as const,
      makers: [MAKER],
      correspondences: [],
    };
    const href = GRIMOIRE_PARAMS.href(PATH, filter);
    const read = GRIMOIRE_PARAMS.read(
      Object.fromEntries(
        [...new Set(new URL(`http://x${href}`).searchParams.keys())].map((key) => [
          key,
          new URL(`http://x${href}`).searchParams.getAll(key),
        ]),
      ),
    );
    expect(read).toEqual(filter);
    expect(GRIMOIRE_PARAMS.variables(filter, LOOKUPS)).toMatchObject({
      moonPhases: ['Waxing Crescent'],
      daysOfWeek: ['Friday', 'Monday'],
      visibilities: ['private'],
      makerIds: [MAKER],
    });
  });

  it('reads a visibility outside the pair and a maker that is not an id as no filter', () => {
    const read = GRIMOIRE_PARAMS.read({
      visibility: ['public'],
      maker: ['not-an-id', MAKER, MAKER],
    });
    expect(read.visibility).toBe('');
    expect(read.makers).toEqual([MAKER]);
  });

  it("round-trips the correspondence picks as repeated `correspondence` values, and becomes the service's `correspondences`", () => {
    const filter = {
      query: '',
      categories: [],
      categoryMode: 'all' as const,
      ...EMPTY,
      correspondences: ['element:fire', 'deity:Testmars'],
    };
    const href = GRIMOIRE_PARAMS.href(PATH, filter);
    const address = new URL(`http://x${href}`).searchParams;
    expect(address.getAll('correspondence')).toEqual(['element:fire', 'deity:Testmars']);

    expect(GRIMOIRE_PARAMS.read({ correspondence: address.getAll('correspondence') })).toEqual(
      filter,
    );
    expect(GRIMOIRE_PARAMS.variables(filter, LOOKUPS)).toEqual({
      correspondences: ['element:fire', 'deity:Testmars'],
    });
  });

  it('round-trips a linked deity’s pick by its slug, and drops one with a blank slug', () => {
    const filter = {
      query: '',
      categories: [],
      categoryMode: 'all' as const,
      ...EMPTY,
      correspondences: ['deityLink:testhecate-testgreek', 'deity:Testhecate'],
    };
    const address = new URL(`http://x${GRIMOIRE_PARAMS.href(PATH, filter)}`).searchParams;
    expect(address.getAll('correspondence')).toEqual([
      'deityLink:testhecate-testgreek',
      'deity:Testhecate',
    ]);
    expect(GRIMOIRE_PARAMS.read({ correspondence: address.getAll('correspondence') })).toEqual(
      filter,
    );

    expect(
      GRIMOIRE_PARAMS.read({
        correspondence: ['deityLink:', 'deityLink:   ', 'deityLink:testhecate-testroman'],
      }),
    ).toMatchObject({ correspondences: ['deityLink:testhecate-testroman'] });
  });

  it('reads a repeated pick once, and drops a pick of an unknown kind or with no value', () => {
    const read = GRIMOIRE_PARAMS.read({
      correspondence: [
        'element:fire',
        'element:fire',
        'planet:Testmars',
        'color:',
        'color:   ',
        'Testmars',
        'celestialBody:Testmars',
        'zodiacSign:Testaries',
        'color:Testred',
        'deity:Testmars',
      ],
    });
    expect(read).toMatchObject({
      correspondences: [
        'element:fire',
        'celestialBody:Testmars',
        'zodiacSign:Testaries',
        'color:Testred',
        'deity:Testmars',
      ],
    });
  });
});
