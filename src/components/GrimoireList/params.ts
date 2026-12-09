import { COMPENDIUM_PARAMS } from '../CompendiumList/params';
import { isRowId } from '../../lib/validation';
import { list } from '../../lib/search-params';
import { typedPick, typedPickName } from '../../lib/typed-deity';
import type { SearchParam } from '../../lib/types';
import {
  defineSearchParams,
  choiceParam,
  searchParam,
  textListParam,
} from '../../lib/search-param-table';

// The grimoire's search parameters: the compendium's text and category filter with the match mode (claude-docs/components/ingredient-search.md,
// "The parameter table"), no status, plus Moon Phases and Days of the Week (free text), Visibility (a fixed
// pair), Coven Members (makers' ids, each checked, repeats dropped) and five correspondence pickers: Celestial
// Bodies, Zodiac and Elements share the compendium's entries, Deities reads a slug or `typed:` and a name, and
// Colours is free text.
const { query, categories, categoryMode, celestialBodies, zodiac, elements } =
  COMPENDIUM_PARAMS.entries;

/** A deity pick: a compendium deity's slug, or `typed:` and the name a spell holds. Anything else, and a repeat, is dropped. */
function readDeityPicks(raw: Parameters<typeof list>[0]): string[] {
  const seen = new Set<string>();
  return list(raw).flatMap((pick) => {
    const typedName = typedPickName(pick);
    const name = typedName ?? pick;
    if (!name || name.includes(':')) return [];
    const value = typedName === null ? name : typedPick(name);
    const folded = value.toLocaleLowerCase();
    if (seen.has(folded)) return [];
    seen.add(folded);
    return [value];
  });
}

export const VISIBILITIES = ['private', 'workspace'] as const;

export const VISIBILITY_LABELS: Record<(typeof VISIBILITIES)[number], string> = {
  private: 'Private',
  workspace: 'Shared',
};

export const GRIMOIRE_PARAMS = defineSearchParams({
  query,
  categories,
  categoryMode,
  moonPhases: textListParam('moonPhase', 'moonPhases'),
  daysOfWeek: textListParam('dayOfWeek', 'daysOfWeek'),
  // One value, not a list: a three-way toggle whose Any is the address with no `visibility`
  // in it. The query still reads a list, so the one pick travels as a one-item list.
  visibility: {
    ...choiceParam('visibility', VISIBILITIES, 'visibilities'),
    toVariable: (value: (typeof VISIBILITIES)[number] | '') => (value ? [value] : undefined),
  },
  makers: searchParam<string[]>({
    name: 'maker',
    variable: 'makerIds',
    read: (raw) => [...new Set(list(raw).filter(isRowId))],
    write: (value) => value,
    toVariable: (value) => (value.length > 0 ? value : undefined),
  }),
  celestialBodies,
  zodiac,
  deities: searchParam<string[]>({
    name: 'deities',
    variable: 'deities',
    read: readDeityPicks,
    write: (value) => value,
    toVariable: (value) => (value.length > 0 ? value : undefined),
  }),
  // Typed as plain text so a filter built in a test or story needs no cast; the read still drops a value outside the set and a repeat.
  elements: {
    ...(elements as SearchParam<string[]>),
    read: (raw) => [...new Set(elements.read(raw))],
  },
  colors: textListParam('colors', 'colors'),
});
