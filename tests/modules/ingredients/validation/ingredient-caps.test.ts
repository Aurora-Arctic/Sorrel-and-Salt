import { describe, it } from 'vitest';
import {
  LIST_ITEM_MAX_LENGTH,
  CATEGORY_ID_LIMIT,
  TEXT_LIST_LIMIT,
  TEXT_MAX_LENGTH,
  TITLE_MAX_LENGTH,
} from '@/lib/text-limits';
import {
  DEITY_LIMIT,
  LOCATOR_MAX_LENGTH,
  REFERENCE_LINK_LIMIT,
  SUBSTITUTE_LIMIT,
  SUPPORTS_LIMIT,
  VARIANT_LIMIT,
} from '@/modules/ingredients/validation/limits';
import {
  CompendiumIngredientInput,
  LocalIngredientInput,
} from '@/modules/ingredients/validation/ingredient';
import { distinctTexts, expectCap, rowIds, textOf } from '../../../support/input-caps';

// Each case sends one field at the size under test beside a base that passes whole, so a refusal can only be the cap's.

const TIERS = [
  { tier: 'a coven ingredient', schema: LocalIngredientInput, base: { name: 'Testwort' } },
  {
    tier: 'a compendium entry',
    schema: CompendiumIngredientInput,
    base: { name: 'Testwort', nomenclature: 'unknown' },
  },
] as const;

/** A form with every field sent, as the form sends them, none of them over a cap. */
const variantOf = (fields: Record<string, unknown> = {}) => ({
  form: 'Dried',
  formId: '',
  description: '',
  safetyNotes: '',
  toxic: false,
  elements: [],
  celestialBodies: [],
  zodiacSigns: [],
  colors: [],
  categoryIds: [],
  substitutes: [],
  references: [],
  ...fields,
});

const referencesOf = (count: number, fields: Record<string, unknown> = {}) =>
  rowIds(count).map((referenceId) => ({ referenceId, ...fields }));

const namedOf = (count: number) => distinctTexts(count).map((name) => ({ name }));

describe.each(TIERS)('$tier', ({ schema, base }) => {
  const withField = (field: string) => (size: number) => ({ ...base, [field]: textOf(size) });

  describe('its text fields', () => {
    it.each([
      ['name', TITLE_MAX_LENGTH],
      ['canonicalName', TITLE_MAX_LENGTH],
      ['description', TEXT_MAX_LENGTH],
      ['safetyNotes', TEXT_MAX_LENGTH],
    ])('caps %s at its limit', (field, limit) => {
      expectCap(schema, withField(field), limit, [field]);
    });
  });

  describe('its lists of short texts', () => {
    it.each(['folkNames', 'celestialBodies', 'zodiacSigns', 'colors'])(
      'caps how many %s it lists',
      (field) => {
        expectCap(
          schema,
          (count) => ({ ...base, [field]: distinctTexts(count) }),
          TEXT_LIST_LIMIT,
          [field],
        );
      },
    );

    it.each(['folkNames', 'celestialBodies', 'zodiacSigns', 'colors'])(
      'caps the length of each of its %s',
      (field) => {
        expectCap(
          schema,
          (length) => ({ ...base, [field]: ['Hedgeleaf', textOf(length)] }),
          LIST_ITEM_MAX_LENGTH,
          [field, 1],
        );
      },
    );
  });

  describe('its lists of rows', () => {
    it('caps how many categories it is filed under', () => {
      expectCap(schema, (count) => ({ ...base, categoryIds: rowIds(count) }), CATEGORY_ID_LIMIT, [
        'categoryIds',
      ]);
    });

    it('caps how many deities it lists, and the name of each', () => {
      expectCap(schema, (count) => ({ ...base, deities: namedOf(count) }), DEITY_LIMIT, [
        'deities',
      ]);
      expectCap(
        schema,
        (length) => ({ ...base, deities: [{ name: textOf(length) }] }),
        TITLE_MAX_LENGTH,
        ['deities', 0, 'name'],
      );
    });

    it('caps how many substitutes it lists, and the name of each', () => {
      expectCap(schema, (count) => ({ ...base, substitutes: namedOf(count) }), SUBSTITUTE_LIMIT, [
        'substitutes',
      ]);
      expectCap(
        schema,
        (length) => ({ ...base, substitutes: [{ name: textOf(length) }] }),
        TITLE_MAX_LENGTH,
        ['substitutes', 0, 'name'],
      );
    });

    it('caps how many references it cites, and the locator of each', () => {
      expectCap(
        schema,
        (count) => ({ ...base, references: referencesOf(count) }),
        REFERENCE_LINK_LIMIT,
        ['references'],
      );
      expectCap(
        schema,
        (length) => ({ ...base, references: referencesOf(1, { locator: textOf(length) }) }),
        LOCATOR_MAX_LENGTH,
        ['references', 0, 'locator'],
      );
    });

    it('caps how many forms it comes in', () => {
      expectCap(
        schema,
        (count) => ({
          ...base,
          variants: distinctTexts(count).map((form) => variantOf({ form })),
        }),
        VARIANT_LIMIT,
        ['variants'],
      );
    });
  });

  describe('each of its forms', () => {
    const withVariant = (fields: (size: number) => Record<string, unknown>) => (size: number) => ({
      ...base,
      variants: [variantOf(fields(size))],
    });

    it.each([
      ['form', TITLE_MAX_LENGTH],
      ['description', TEXT_MAX_LENGTH],
      ['safetyNotes', TEXT_MAX_LENGTH],
    ])('caps its %s at its limit', (field, limit) => {
      expectCap(
        schema,
        withVariant((size) => ({ [field]: textOf(size) })),
        limit,
        ['variants', 0, field],
      );
    });

    it.each(['celestialBodies', 'zodiacSigns', 'colors'])(
      'caps how many %s it lists, and the length of each',
      (field) => {
        expectCap(
          schema,
          withVariant((count) => ({ [field]: distinctTexts(count) })),
          TEXT_LIST_LIMIT,
          ['variants', 0, field],
        );
        expectCap(
          schema,
          withVariant((length) => ({ [field]: ['Hedgeleaf', textOf(length)] })),
          LIST_ITEM_MAX_LENGTH,
          ['variants', 0, field, 1],
        );
      },
    );

    it('caps how many categories it is filed under', () => {
      expectCap(
        schema,
        withVariant((count) => ({ categoryIds: rowIds(count) })),
        CATEGORY_ID_LIMIT,
        ['variants', 0, 'categoryIds'],
      );
    });

    it('caps how many substitutes it lists, and the name of each', () => {
      expectCap(
        schema,
        withVariant((count) => ({ substitutes: namedOf(count) })),
        SUBSTITUTE_LIMIT,
        ['variants', 0, 'substitutes'],
      );
      expectCap(
        schema,
        withVariant((length) => ({ substitutes: [{ name: textOf(length) }] })),
        TITLE_MAX_LENGTH,
        ['variants', 0, 'substitutes', 0, 'name'],
      );
    });

    it('caps how many references it cites, and the locator of each', () => {
      expectCap(
        schema,
        withVariant((count) => ({ references: referencesOf(count) })),
        REFERENCE_LINK_LIMIT,
        ['variants', 0, 'references'],
      );
      expectCap(
        schema,
        withVariant((length) => ({ references: referencesOf(1, { locator: textOf(length) }) })),
        LOCATOR_MAX_LENGTH,
        ['variants', 0, 'references', 0, 'locator'],
      );
    });
  });
});

// Only a compendium citation records what it supports; a coven's refuses the field outright.
describe('a compendium citation', () => {
  const base = { name: 'Testwort', nomenclature: 'unknown' };
  // A repeat is written once rather than refused, so repeating one field reaches any count.
  const supporting = (count: number) => Array.from({ length: count }, () => 'name');

  it('caps how many fields of the entry it supports', () => {
    expectCap(
      CompendiumIngredientInput,
      (count) => ({ ...base, references: referencesOf(1, { supports: supporting(count) }) }),
      SUPPORTS_LIMIT,
      ['references', 0, 'supports'],
    );
  });

  it('caps how many fields of a form it supports', () => {
    expectCap(
      CompendiumIngredientInput,
      (count) => ({
        ...base,
        variants: [
          variantOf({
            references: referencesOf(1, {
              supports: Array.from({ length: count }, () => 'form'),
            }),
          }),
        ],
      }),
      SUPPORTS_LIMIT,
      ['variants', 0, 'references', 0, 'supports'],
    );
  });
});
