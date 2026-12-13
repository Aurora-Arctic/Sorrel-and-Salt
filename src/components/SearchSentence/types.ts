import type { SearchSentence as SearchSentenceFragments } from '../IngredientSearch/types';

export interface SearchSentenceProps {
  /** What the list is searching for, from `buildSearchSentence`. Its values are drawn as text, never links. */
  sentence: SearchSentenceFragments;
  query: string;
  pending: boolean;
  className?: string;
}

export interface ClausePart {
  text: string;
  strong?: boolean;
  join?: boolean;
}

export interface SentenceParts {
  lead: string;
  term: string;
  clauses: ClausePart[];
}

export type Region = 'lead' | 'term' | 'clauses';

export interface Goal {
  lead: string;
  term: string;
  clauses: string;
}

export interface Line extends Goal {
  caret: Region;
}
