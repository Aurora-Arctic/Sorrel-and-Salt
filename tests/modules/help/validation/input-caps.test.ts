import { describe, it } from 'vitest';
import { TEXT_MAX_LENGTH, TITLE_MAX_LENGTH } from '@/lib/text-limits';
import { HELP_BODY_MAX_LENGTH, HELP_ID_LIST_LIMIT } from '@/modules/help/validation/limits';
import { HelpArticleInput, HelpArticlePatch } from '@/modules/help/validation/help';
import { expectCap, rowIds, textOf } from '../../../support/input-caps';

describe.each([
  {
    save: 'a new help article',
    schema: HelpArticleInput,
    base: { kind: 'article', title: 'Testwort', body: 'How to.' },
  },
  { save: 'a help article patch', schema: HelpArticlePatch, base: {} },
])('$save', ({ schema, base }) => {
  it.each([
    ['title', TITLE_MAX_LENGTH],
    ['body', HELP_BODY_MAX_LENGTH],
    ['summary', TEXT_MAX_LENGTH],
    ['searchTerms', TEXT_MAX_LENGTH],
  ])('caps its %s at its limit', (field, limit) => {
    expectCap(schema, (length) => ({ ...base, [field]: textOf(length) }), limit, [field]);
  });

  it('caps how many children it orders', () => {
    expectCap(schema, (count) => ({ ...base, childIds: rowIds(count) }), HELP_ID_LIST_LIMIT, [
      'childIds',
    ]);
  });
});
