import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { tidy, trimEnds } from '@/lib/formats';
import { TEXT_MAX_LENGTH, TITLE_MAX_LENGTH } from '@/lib/text-limits';
import { optionalText, requiredText } from '@/lib/validation';
import { expectCap, refusedPaths, textOf } from '../support/input-caps';

const inField = (schema: z.ZodType) => z.object({ field: schema });
const field = (size: number) => ({ field: textOf(size) });

describe('requiredText', () => {
  it('accepts text at the default cap and refuses it one character over', () => {
    expectCap(inField(requiredText('Fill it in')), field, TEXT_MAX_LENGTH, ['field']);
  });

  it('takes a smaller cap for a field that names one', () => {
    expectCap(
      inField(requiredText('Fill it in', tidy, TITLE_MAX_LENGTH)),
      field,
      TITLE_MAX_LENGTH,
      ['field'],
    );
  });

  it('counts the text after its format, so spaces the format removes do not count', () => {
    const schema = inField(requiredText('Fill it in', trimEnds));

    expect(refusedPaths(schema, { field: `  ${textOf(TEXT_MAX_LENGTH)}\n` })).toEqual([]);
    expect(refusedPaths(schema, { field: textOf(TEXT_MAX_LENGTH + 1) })).toContainEqual(['field']);
  });
});

describe('optionalText', () => {
  it('accepts text at the default cap and refuses it one character over', () => {
    expectCap(inField(optionalText()), field, TEXT_MAX_LENGTH, ['field']);
  });

  it('takes a smaller cap for a field that names one', () => {
    expectCap(inField(optionalText(tidy, TITLE_MAX_LENGTH)), field, TITLE_MAX_LENGTH, ['field']);
  });

  it('still takes no value at all', () => {
    const schema = inField(optionalText(tidy, TITLE_MAX_LENGTH));

    expect(refusedPaths(schema, { field: null })).toEqual([]);
    expect(refusedPaths(schema, {})).toEqual([]);
    expect(refusedPaths(schema, { field: textOf(TITLE_MAX_LENGTH + 1) })).toContainEqual(['field']);
  });
});
