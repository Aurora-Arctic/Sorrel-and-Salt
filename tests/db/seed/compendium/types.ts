import type { RenderableEntryFile } from '../../../support/seed/types';

/** One wording a safety note may not carry, or must be flagged for: the pattern and why it is there. */
export interface WordingRule {
  pattern: RegExp;
  reason: string;
}

/** Where a note's wording hit a rule: the words matched and the sentence they sit in. */
export interface WordingMatch {
  phrase: string;
  sentence: string;
}

/** A `safetyNotes` value as the corpus tests read it: on the entry, or on one of its forms by form name. */
export interface SafetyNote {
  path: string;
  /** `entry`, or the form's name. */
  target: string;
  text: string;
  toxic: boolean;
}

/** A note that names poison or toxicity on an unflagged entry or form, which the owner has decided stays unflagged. */
export interface ToxicException {
  path: string;
  /** `entry`, or the form's name. */
  target: string;
  reason: string;
}

/** One row of the seed roster, `candidates.md`. */
export interface RosterRow {
  number: string;
  label: string;
  /** Without its italics; absent where the roster writes a dash. */
  formalName?: string;
}

export interface FixtureFolder {
  root: string;
  write: (path: string, text: string) => void;
  writeEntry: (file: RenderableEntryFile, at?: string) => void;
  remove: () => void;
}
