import 'server-only';
import type { Cursor, PageCount, PageEntry, PageRequest } from '../../../lib/types';
import { trimmedOrUndefined } from '../../../lib/text';
import { assertSearchText, isRowId } from '../../../lib/validation';

// How a curated vocabulary's list and its count read their filter, written
// once for the three filtered by a group (categories, forms, deities). Each
// service still builds its own two cached reads, so each cache key is spelled
// beside the read it names; this file only wraps them. Internal to the module; the index exports no part of it.

/**
 * The filter as the repository reads it, its query trimmed and a blank one dropped; `undefined` when `idKey` holds an id that is not a uuid,
 * which would be a driver error at the comparison. Without an `idKey` the filter always reads.
 */
export function readableFilter<Filter extends { query?: string }>(filter: Filter): Filter;
export function readableFilter<Filter extends { query?: string }>(
  filter: Filter,
  idKey: Exclude<keyof Filter, 'query'>,
): Filter | undefined;
export function readableFilter<Filter extends { query?: string }>(
  filter: Filter,
  idKey?: Exclude<keyof Filter, 'query'>,
): Filter | undefined {
  assertSearchText(filter.query);
  const id = idKey === undefined ? undefined : filter[idKey];
  if (id !== undefined && !isRowId(id)) return undefined;
  return { ...filter, query: trimmedOrUndefined(filter.query) };
}

/** A filtered list and its count over the two cached reads given: a filter naming no group lists and counts nothing, without a read. */
export function cachedFilteredList<Filter extends { query?: string }, Row>(
  cachedPage: (filter: Filter, page: PageRequest) => Promise<PageEntry<Row>[]>,
  cachedCount: (filter: Filter, start: Cursor | undefined) => Promise<PageCount>,
  idKey: Exclude<keyof Filter, 'query'>,
): {
  list: (filter: Filter, page: PageRequest) => Promise<PageEntry<Row>[]>;
  count: (filter: Filter, start: Cursor | undefined) => Promise<PageCount>;
} {
  return {
    list: async (filter, page) => {
      const read = readableFilter(filter, idKey);
      return read ? cachedPage(read, page) : [];
    },
    count: async (filter, start) => {
      const read = readableFilter(filter, idKey);
      return read ? cachedCount(read, start) : { totalCount: 0, countBefore: null };
    },
  };
}
