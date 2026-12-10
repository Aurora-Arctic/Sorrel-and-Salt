import { describe, it } from 'vitest';
import { CATEGORY_ID_LIMIT, TEXT_MAX_LENGTH, TITLE_MAX_LENGTH } from '@/lib/text-limits';
import { SPELL_STEP_LIMIT, WORKING_PARTICIPANT_LIMIT } from '@/modules/grimoire/validation/limits';
import { SpellInput, UpdateSpellInput } from '@/modules/grimoire/validation/spell';
import { WorkingInput } from '@/modules/grimoire/validation/working';
import { distinctTexts, expectCap, rowIds, textOf } from '../../../support/input-caps';

describe.each([
  { save: 'a new spell', schema: SpellInput, base: {} },
  { save: 'a spell update', schema: UpdateSpellInput, base: { expectedRevision: null } },
])('$save', ({ schema, base }) => {
  it.each([
    ['title', TITLE_MAX_LENGTH],
    ['intent', TEXT_MAX_LENGTH],
    ['jarDescription', TEXT_MAX_LENGTH],
    ['sealWaxColor', TEXT_MAX_LENGTH],
    ['moonPhase', TEXT_MAX_LENGTH],
    ['dayOfWeek', TEXT_MAX_LENGTH],
    ['note', TEXT_MAX_LENGTH],
  ])('caps its %s at its limit', (field, limit) => {
    expectCap(schema, (length) => ({ ...base, [field]: textOf(length) }), limit, [field]);
  });

  it('caps how many categories are assigned to it', () => {
    expectCap(schema, (count) => ({ ...base, categoryIds: rowIds(count) }), CATEGORY_ID_LIMIT, [
      'categoryIds',
    ]);
  });

  it('caps how many steps it holds', () => {
    expectCap(
      schema,
      (count) => ({ ...base, steps: distinctTexts(count).map((body) => ({ body })) }),
      SPELL_STEP_LIMIT,
      ['steps'],
    );
  });

  it('caps the instruction of a step', () => {
    expectCap(
      schema,
      (length) => ({ ...base, steps: [{ body: textOf(length) }] }),
      TEXT_MAX_LENGTH,
      ['steps', 0, 'body'],
    );
  });

  it.each(['name', 'form'])('caps the %s a step writes for its ingredient', (field) => {
    expectCap(
      schema,
      (length) => ({ ...base, steps: [{ name: 'Testwort', [field]: textOf(length) }] }),
      TITLE_MAX_LENGTH,
      ['steps', 0, field],
    );
  });
});

describe('a working', () => {
  const base = { workedOn: '2026-01-01' };

  it('caps its note', () => {
    expectCap(WorkingInput, (length) => ({ ...base, note: textOf(length) }), TEXT_MAX_LENGTH, [
      'note',
    ]);
  });

  it('caps how many people took part', () => {
    expectCap(
      WorkingInput,
      (count) => ({ ...base, participants: distinctTexts(count).map((name) => ({ name })) }),
      WORKING_PARTICIPANT_LIMIT,
      ['participants'],
    );
  });

  it('caps the name written for one who took part', () => {
    expectCap(
      WorkingInput,
      (length) => ({ ...base, participants: [{ name: textOf(length) }] }),
      TITLE_MAX_LENGTH,
      ['participants', 0, 'name'],
    );
  });
});
