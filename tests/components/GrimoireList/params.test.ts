import { describe, expect, it } from 'vitest';
import { COMPENDIUM_PARAMS } from '@/components/CompendiumList/params';
import { GRIMOIRE_PARAMS } from '@/components/GrimoireList/params';

// Every facet as an empty address reads it, so a filter below names only what it sets.
const EMPTY = GRIMOIRE_PARAMS.read({});
const MAKER = '00000000-0000-4000-8000-000000000001';
const PATH = '/coven/test-coven/grimoire';
const LOOKUPS = { categories: new Map([['protection', 'cat-1']]) };

describe('the grimoire parameter table', () => {
  it('is the compendium search text and category filter, the four facets, then the five correspondence pickers', () => {
    expect(Object.keys(GRIMOIRE_PARAMS.entries).sort()).toEqual(
      [
        'categories',
        'categoryMode',
        'celestialBodies',
        'colors',
        'daysOfWeek',
        'deities',
        'elements',
        'makers',
        'moonPhases',
        'query',
        'visibility',
        'zodiac',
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
      ...EMPTY,
      query: 'hearth',
      categories: ['protection'],
      categoryMode: 'any',
    });
  });

  it('becomes the grimoire query variables, the category slugs as ids', () => {
    const filter = {
      ...EMPTY,
      query: 'hearth',
      categories: ['protection'],
      categoryMode: 'any' as const,
    };
    expect(GRIMOIRE_PARAMS.variables(filter, LOOKUPS)).toEqual({
      query: 'hearth',
      categoryIds: ['cat-1'],
      categoryMode: 'any',
    });
  });

  it("round-trips the four facets, and becomes the service's filter fields", () => {
    const filter = {
      ...EMPTY,
      moonPhases: ['Waxing Crescent'],
      daysOfWeek: ['Friday', 'Monday'],
      visibility: 'private' as const,
      makers: [MAKER],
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

  // Every address parameter of the filter, each value repeated as written.
  const addressOf = (filter: Partial<typeof EMPTY>) => {
    const params = new URL(`http://x${GRIMOIRE_PARAMS.href(PATH, filter)}`).searchParams;
    return Object.fromEntries([...new Set(params.keys())].map((key) => [key, params.getAll(key)]));
  };

  it("round-trips each correspondence picker under the compendium's address name, and becomes the service's field for it", () => {
    const filter = {
      ...EMPTY,
      celestialBodies: ['Testmoon', 'Testsun'],
      zodiac: ['Testaries'],
      deities: ['testhecate-testgreek', 'typed:Testmars'],
      elements: ['fire', 'water'],
      colors: ['Testred'],
    };
    const address = addressOf(filter);
    expect(address).toEqual({
      celestialBodies: ['Testmoon', 'Testsun'],
      zodiac: ['Testaries'],
      deities: ['testhecate-testgreek', 'typed:Testmars'],
      elements: ['fire', 'water'],
      colors: ['Testred'],
    });
    expect(GRIMOIRE_PARAMS.read(address)).toEqual(filter);
    expect(GRIMOIRE_PARAMS.variables(filter, LOOKUPS)).toEqual({
      celestialBodies: ['Testmoon', 'Testsun'],
      zodiacSigns: ['Testaries'],
      deities: ['testhecate-testgreek', 'typed:Testmars'],
      elements: ['fire', 'water'],
      colors: ['Testred'],
    });
    for (const key of ['celestialBodies', 'zodiac', 'deities', 'elements'] as const) {
      expect(GRIMOIRE_PARAMS.entries[key].name).toBe(COMPENDIUM_PARAMS.entries[key].name);
    }
  });

  it('reads nothing from the single correspondence parameter it replaces', () => {
    expect(GRIMOIRE_PARAMS.read({ correspondence: ['element:fire', 'deity:Testmars'] })).toEqual(
      GRIMOIRE_PARAMS.read({}),
    );
  });

  it('reads a deity as a slug or as `typed:` and a name, dropping a blank one, one with another colon, and a repeat', () => {
    // The precondition: a well-formed value of each shape is kept, so a drop below is the rule's.
    expect(
      GRIMOIRE_PARAMS.read({ deities: ['testhecate-testgreek', 'typed:Testmars'] }),
    ).toMatchObject({ deities: ['testhecate-testgreek', 'typed:Testmars'] });
    expect(
      GRIMOIRE_PARAMS.read({
        deities: [
          'testhecate-testroman',
          ' testhecate-testroman ',
          'typed:',
          'typed:   ',
          'typed:Testmars',
          'typed: testmars ',
          'deity:Testmars',
          'deityLink:testhecate-testgreek',
          '',
        ],
      }),
    ).toMatchObject({ deities: ['testhecate-testroman', 'typed:Testmars'] });
  });

  it('reads a repeated value once in each picker, ignoring capitals, and drops an element outside the set', () => {
    expect(
      GRIMOIRE_PARAMS.read({
        celestialBodies: ['Testmoon', 'testmoon', ' '],
        zodiac: ['Testaries', 'TESTARIES'],
        elements: ['fire', 'fire', 'plasma', 'water'],
        colors: ['Testred', ' testred '],
      }),
    ).toMatchObject({
      celestialBodies: ['Testmoon'],
      zodiac: ['Testaries'],
      elements: ['fire', 'water'],
      colors: ['Testred'],
    });
  });
});
