import { z } from 'zod';
import { limitMessage, tidy, trimEnds } from '../../../lib/formats';
import { TEXT_MAX_LENGTH, TITLE_MAX_LENGTH } from '../../../lib/text-limits';
import { cappedList, requiredRowId, requiredText } from '../../../lib/validation';
import { DOCUMENT_BODY_MAX_LENGTH, DOCUMENT_SUMMARY_LIMIT } from './limits';

export const DocumentInput = z.object({
  title: requiredText('Write a title', tidy, TITLE_MAX_LENGTH),
  lede: requiredText('Write a lede', trimEnds, TEXT_MAX_LENGTH),
});

export const SummariesInput = z.object({
  summaries: cappedList(
    z.object({
      versionId: requiredRowId('Choose a document version from the list'),
      summary: requiredText('Write what changed', trimEnds),
    }),
    DOCUMENT_SUMMARY_LIMIT,
  ),
});

// What a draft save sends: the heading's rules are `DocumentInput`'s, the one set the editor's form imports.
export const DocumentDraftInput = DocumentInput.extend({
  body: z.string().max(DOCUMENT_BODY_MAX_LENGTH, { error: limitMessage(DOCUMENT_BODY_MAX_LENGTH) }),
});
