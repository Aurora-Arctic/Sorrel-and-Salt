import { describe, it } from 'vitest';
import {
  LIST_ITEM_MAX_LENGTH,
  TEXT_LIST_LIMIT,
  TEXT_MAX_LENGTH,
  TITLE_MAX_LENGTH,
} from '@/lib/text-limits';
import { curatedValueInput } from '@/lib/validation';
import {
  CelestialBodyInput,
  ZodiacSignInput,
} from '@/modules/vocabulary/validation/astrology-value';
import { CategoryInput } from '@/modules/vocabulary/validation/category';
import { DeityInput } from '@/modules/vocabulary/validation/deity';
import { DeityTraditionInput } from '@/modules/vocabulary/validation/deity-tradition';
import { IngredientFormGroupInput } from '@/modules/vocabulary/validation/ingredient-form-group';
import { IngredientFormValueInput } from '@/modules/vocabulary/validation/ingredient-form-value';
import { distinctTexts, expectCap, rowIds, textOf } from '../../../support/input-caps';

const [groupId, traditionId] = rowIds(2);
const named = { name: 'Testwort', description: 'A value to test with.' };

// A category group is the curated value with two colours, each refused unless it is a hex, so its name and description are reached through the shared shape.
describe.each([
  { value: 'the shared curated value', schema: curatedValueInput('value'), base: named },
  { value: 'a celestial body', schema: CelestialBodyInput, base: named },
  { value: 'a zodiac sign', schema: ZodiacSignInput, base: named },
  { value: 'a category', schema: CategoryInput, base: { ...named, groupId } },
  { value: 'a deity tradition', schema: DeityTraditionInput, base: named },
  { value: 'a deity', schema: DeityInput, base: { ...named, traditionId } },
  { value: 'a form group', schema: IngredientFormGroupInput, base: named },
  { value: 'a form', schema: IngredientFormValueInput, base: { ...named, groupId } },
])('$value', ({ schema, base }) => {
  it.each([
    ['name', TITLE_MAX_LENGTH],
    ['description', TEXT_MAX_LENGTH],
  ])('caps its %s at its limit', (field, limit) => {
    expectCap(schema, (length) => ({ ...base, [field]: textOf(length) }), limit, [field]);
  });
});

describe("a deity's other names", () => {
  const base = { ...named, traditionId };

  it('caps how many it lists', () => {
    expectCap(
      DeityInput,
      (count) => ({ ...base, otherNames: distinctTexts(count) }),
      TEXT_LIST_LIMIT,
      ['otherNames'],
    );
  });

  it('caps the length of each', () => {
    expectCap(
      DeityInput,
      (length) => ({ ...base, otherNames: ['Hedgeleaf', textOf(length)] }),
      LIST_ITEM_MAX_LENGTH,
      ['otherNames', 1],
    );
  });
});
