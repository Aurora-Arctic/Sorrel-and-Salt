import { z } from 'zod';
import { TITLE_MAX_LENGTH } from '../../../lib/text-limits';
import { cappedList, trimmedText } from '../../../lib/validation';
import { FILTER_LIST_LIMIT, STOCK_BATCH_LIMIT } from './limits';

// The arguments a service takes beside its input schemas, each held to its cap before anything is read.

/** How many jars one save may create, change and delete; the rows themselves are parsed one by one. */
export const StockBatchCaps = z.object({
  create: cappedList(z.unknown(), STOCK_BATCH_LIMIT),
  update: cappedList(z.unknown(), STOCK_BATCH_LIMIT),
  delete: cappedList(z.unknown(), STOCK_BATCH_LIMIT),
});

export const DuplicateSearch = z.object({ name: trimmedText(TITLE_MAX_LENGTH) });

export const FormSuggestion = z.object({ form: trimmedText(TITLE_MAX_LENGTH).optional() });

export const HeldInCovens = z.object({ covenIds: cappedList(z.string(), FILTER_LIST_LIMIT) });
