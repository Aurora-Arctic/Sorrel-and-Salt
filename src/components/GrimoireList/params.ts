import { COMPENDIUM_PARAMS } from '../CompendiumList/params';
import { isRowId } from '../../lib/validation';
import { list } from '../../lib/search-params';
import { readCorrespondencePicks } from '../../lib/correspondence-picks';
import {
  defineSearchParams,
  choiceParam,
  searchParam,
  textListParam,
} from '../../lib/search-param-table';

// The grimoire's search parameters: the compendium's text and category filter with the match mode (claude-docs/components/ingredient-search.md,
// "The parameter table"), no status, plus Moon Phases and Days of the Week (free text), Visibility (a fixed
// pair), Coven Members (makers' ids, each checked, repeats dropped) and Correspondences (`<kind>:<value>` picks, an
// unknown kind, a blank value and a repeat dropped).
const { query, categories, categoryMode } = COMPENDIUM_PARAMS.entries;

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
  correspondences: searchParam<string[]>({
    name: 'correspondence',
    variable: 'correspondences',
    read: (raw) => readCorrespondencePicks(list(raw)),
    write: (value) => value,
    toVariable: (value) => (value.length > 0 ? value : undefined),
  }),

  // Shells for the five correspondence pickers, which the tests describe and the implementation fills.
  celestialBodies: searchParam<string[]>({
    name: 'celestialBodies',
    variable: 'celestialBodies',
    read: () => [],
    write: () => undefined,
    toVariable: () => undefined,
  }),
  zodiac: searchParam<string[]>({
    name: 'zodiac',
    variable: 'zodiacSigns',
    read: () => [],
    write: () => undefined,
    toVariable: () => undefined,
  }),
  deities: searchParam<string[]>({
    name: 'deities',
    variable: 'deities',
    read: () => [],
    write: () => undefined,
    toVariable: () => undefined,
  }),
  elements: searchParam<string[]>({
    name: 'elements',
    variable: 'elements',
    read: () => [],
    write: () => undefined,
    toVariable: () => undefined,
  }),
  colors: searchParam<string[]>({
    name: 'colors',
    variable: 'colors',
    read: () => [],
    write: () => undefined,
    toVariable: () => undefined,
  }),
});
