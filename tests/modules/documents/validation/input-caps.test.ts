import { describe, it } from 'vitest';
import { TEXT_MAX_LENGTH, TITLE_MAX_LENGTH } from '@/lib/text-limits';
import { DOCUMENT_SUMMARY_LIMIT } from '@/modules/documents/validation/limits';
import { DocumentInput, SummariesInput } from '@/modules/documents/validation/documents';
import { expectCap, rowIds, textOf } from '../../../support/input-caps';

describe('a document', () => {
  const base = { title: 'Testwort Terms', lede: 'What these terms cover.' };

  it.each([
    ['title', TITLE_MAX_LENGTH],
    ['lede', TEXT_MAX_LENGTH],
  ])('caps its %s at its limit', (field, limit) => {
    expectCap(DocumentInput, (length) => ({ ...base, [field]: textOf(length) }), limit, [field]);
  });
});

describe('the summaries mailed with the documents', () => {
  it('caps how many versions they summarise', () => {
    expectCap(
      SummariesInput,
      (count) => ({
        summaries: rowIds(count).map((versionId) => ({ versionId, summary: 'Reworded.' })),
      }),
      DOCUMENT_SUMMARY_LIMIT,
      ['summaries'],
    );
  });

  it('caps each summary', () => {
    expectCap(
      SummariesInput,
      (length) => ({ summaries: [{ versionId: rowIds(1)[0], summary: textOf(length) }] }),
      TEXT_MAX_LENGTH,
      ['summaries', 0, 'summary'],
    );
  });
});
