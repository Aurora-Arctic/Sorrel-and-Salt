import { describe, expect, it } from 'vitest';
import { loadCompendium } from '@/db/seed/compendium/load';
import { fromRoot } from '../../../support/paths';
import { SAFETY_CLAIMS, TOXIC_WORDS, safetyNotesOf, wordingMatches } from './safety-wording';
import type { SafetyNote, ToxicException } from './types';

// The notes the owner has read and decided stay unflagged although they name poison: a source that says
// the thing is poisonous only to an animal that is neither a person nor a pet, for example.
const TOXIC_EXCEPTIONS: readonly ToxicException[] = [];

const loaded = loadCompendium(fromRoot('compendium'));
const notes = safetyNotesOf(loaded.files.filter((file) => file.status === 'approved'));

const where = (note: Pick<SafetyNote, 'path' | 'target'>) =>
  `${note.path} (${note.target === 'entry' ? 'entry' : `form ${note.target}`})`;

const isException = (note: SafetyNote) =>
  TOXIC_EXCEPTIONS.some(
    (exception) => exception.path === note.path && exception.target === note.target,
  );

describe('the safety notes of the approved compendium files', () => {
  it('are read, on entries and on forms, flagged and unflagged', () => {
    expect(notes.some((note) => note.target === 'entry')).toBe(true);
    expect(notes.some((note) => note.target !== 'entry')).toBe(true);
    expect(notes.some((note) => note.toxic)).toBe(true);
    expect(notes.some((note) => !note.toxic)).toBe(true);
  });

  it('never say the ingredient or form is safe', () => {
    const claims = notes.flatMap((note) =>
      wordingMatches(note.text, SAFETY_CLAIMS).map(
        ({ phrase, sentence }) => `${where(note)}: "${phrase}" in "${sentence}"`,
      ),
    );
    expect(claims).toEqual([]);
  });

  it('that say poisonous, toxic or fatal sit on a flagged entry or form', () => {
    const unflagged = notes
      .filter((note) => !note.toxic && !isException(note))
      .flatMap((note) =>
        wordingMatches(note.text, TOXIC_WORDS).map(
          ({ phrase, sentence }) => `${where(note)}: "${phrase}" in "${sentence}"`,
        ),
      );
    expect(unflagged).toEqual([]);
  });

  it('leave unflagged only where an owner-decided exception still applies', () => {
    const stale = TOXIC_EXCEPTIONS.filter((exception) => {
      const note = notes.find(
        (candidate) => candidate.path === exception.path && candidate.target === exception.target,
      );
      return (
        note === undefined || note.toxic || wordingMatches(note.text, TOXIC_WORDS).length === 0
      );
    }).map((exception) => `${where(exception)}: ${exception.reason}`);
    expect(stale).toEqual([]);
  });
});
