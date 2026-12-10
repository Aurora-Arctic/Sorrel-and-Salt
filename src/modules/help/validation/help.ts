import { z } from 'zod';
import { tidy, trimEnds } from '@/lib/formats';
import { TITLE_MAX_LENGTH } from '@/lib/text-limits';
import { RowId, cappedList, optionalText, requiredText } from '@/lib/validation';
import { HELP_BODY_MAX_LENGTH, HELP_ID_LIST_LIMIT } from './limits';
import { helpArticleKind, helpAudience } from '../schema/help-articles';

const Kind = z.enum(helpArticleKind.enumValues);
const Audience = z.enum(helpAudience.enumValues);
const Position = z
  .number()
  .int('Give the position as a whole number')
  .nonnegative('Give the position as 0 or more')
  .nullish();

const ChildIds = cappedList(RowId, HELP_ID_LIST_LIMIT, 'Choose articles as the children')
  .refine((ids) => new Set(ids).size === ids.length, 'Choose each child once')
  .nullish();

export const HelpArticleInput = z.object({
  kind: Kind,
  title: requiredText('Give the article a title', tidy, TITLE_MAX_LENGTH),
  body: requiredText('Give the article a body', trimEnds, HELP_BODY_MAX_LENGTH),
  audience: Audience.nullish(),
  summary: optionalText(trimEnds),
  searchTerms: optionalText(),
  position: Position,
  parentId: RowId.nullish(),
  childIds: ChildIds,
});

// Every kind parses, so a save restating its own kind passes; the service refuses any change but article and guide.
export const HelpArticlePatch = z.object({
  kind: Kind.nullish(),
  title: requiredText('Give the article a title', tidy, TITLE_MAX_LENGTH).nullish(),
  body: requiredText('Give the article a body', trimEnds, HELP_BODY_MAX_LENGTH).nullish(),
  audience: Audience.nullish(),
  summary: optionalText(trimEnds),
  searchTerms: optionalText(),
  position: Position,
  parentId: RowId.nullish(),
  childIds: ChildIds,
});

export const OrderedIds = z.object({ ids: cappedList(z.string(), HELP_ID_LIST_LIMIT) });
