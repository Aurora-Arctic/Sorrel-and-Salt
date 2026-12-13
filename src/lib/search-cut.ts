import { SEARCH_TEXT_MAX_LENGTH } from './text-limits';
import type { SearchCut } from './types';

const isHighSurrogate = (unit: string): boolean => /[\uD800-\uDBFF]/.test(unit);

/** Text cut to its first `limit` characters. The cut falls before a character's second half, never inside an emoji. */
export function cutText(raw: string, limit: number): SearchCut {
  if (raw.length <= limit) return { text: raw, cut: false };
  const end = isHighSurrogate(raw[limit - 1]) ? limit - 1 : limit;
  return { text: raw.slice(0, end), cut: true };
}

/** A search text cut to its cap, so a page or type-ahead never sends the server one it refuses. */
export const cutSearch = (raw: string): SearchCut => cutText(raw, SEARCH_TEXT_MAX_LENGTH);
