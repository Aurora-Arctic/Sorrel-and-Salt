import { SEARCH_TEXT_MAX_LENGTH } from './text-limits';
import type { SearchCut } from './types';

const isHighSurrogate = (unit: string): boolean => /[\uD800-\uDBFF]/.test(unit);

/**
 * A search text cut to its first `SEARCH_TEXT_MAX_LENGTH` characters, so a page never sends the server one it
 * refuses. The cut falls before a character's second half, never inside an emoji.
 */
export function cutSearch(raw: string): SearchCut {
  if (raw.length <= SEARCH_TEXT_MAX_LENGTH) return { text: raw, cut: false };
  const end = isHighSurrogate(raw[SEARCH_TEXT_MAX_LENGTH - 1])
    ? SEARCH_TEXT_MAX_LENGTH - 1
    : SEARCH_TEXT_MAX_LENGTH;
  return { text: raw.slice(0, end), cut: true };
}
