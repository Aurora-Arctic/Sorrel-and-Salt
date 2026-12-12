import type { SeedCompendiumFile } from '@/db/seed/types';
import type { SafetyNote, WordingMatch, WordingRule } from './types';

/** Wording that says an ingredient or form is safe. A safety note records a hazard only. */
export const SAFETY_CLAIMS: readonly WordingRule[] = [
  {
    // A negation a word or two before, or a limit passed ("above safe limits"), states a hazard instead.
    pattern:
      /(?<!\b(?:not|never|no|nor|isn't|aren't|hardly)\s+(?:[\w-]+\s+){0,2})(?<!\b(?:above|beyond|over|exceeds?|exceeding)\s+)\bsafe(?:ly)?\b/gi,
    reason: 'calls the thing safe',
  },
  {
    pattern: /\bgenerally\s+(?:regarded|recogni[sz]ed)\s+as\s+safe\b/gi,
    reason: 'the FDA status, which says only that the thing is safe',
  },
  {
    // Case-sensitive, so the word "grass" and the name "Mardi Gras" stay clear of it.
    pattern: /\bGRAS\b/g,
    reason: 'the acronym of "generally recognised as safe"',
  },
  {
    pattern: /\bnon[-\s]?toxic\b/gi,
    reason: 'says the thing is not toxic',
  },
  {
    pattern: /\b(?:no|free\s+(?:of|from))\s+(?:any\s+)?known\s+hazards?\b/gi,
    reason: 'says the thing has no hazard',
  },
  {
    pattern: /\bnegligible\s+toxicity\b/gi,
    reason: 'says the thing is all but harmless',
  },
  {
    // A list of AHPA class codes that holds a bare 1; 2b, 2d and the rest state a restriction and pass.
    pattern:
      /\b(?:AHPA|safety)\s+(?:safety\s+)?class(?:es)?\s+(?:[1-4][a-d]?\s*(?:,|and|or|&|\/)\s*)*1(?![\da-d])/gi,
    reason: 'AHPA safety class 1, which says only that the herb can be taken safely',
  },
  {
    // The letter is matched in capitals alone, so the article "a" after the words stays clear of it.
    pattern: /\b[Ii]nteraction\s+[Cc]lass(?:es)?\s*(?::|is|of)?\s*(?:[BC]\s*(?:,|and|or)\s*)*A\b/g,
    reason: 'AHPA interaction class A, which says no interaction is expected',
  },
  {
    pattern: /\bA\s+as\s+(?:its|the)\s+[Ii]nteraction\s+[Cc]lass\b/g,
    reason: 'AHPA interaction class A, written the other way round',
  },
];

/** Wording that says an ingredient or form is poisonous, which the `toxic` flag must agree with. */
export const TOXIC_WORDS: readonly WordingRule[] = [
  {
    pattern: /\bpoison(?:s|ous|ed|ing|ings)?\b/gi,
    reason: 'names poison or poisoning',
  },
  {
    // "Non-toxic" is a safety claim, which SAFETY_CLAIMS fails on its own.
    pattern: /(?<!\bnon[-\s]?)\btoxic\b/gi,
    reason: 'calls the thing toxic',
  },
  {
    pattern: /\bfatal(?:ly|ity|ities)?\b/gi,
    reason: 'says the thing can kill',
  },
  {
    pattern: /\bdeadly\b/gi,
    reason: 'says the thing can kill',
  },
  {
    pattern: /\blethal\b/gi,
    reason: 'says the thing can kill',
  },
];

const SENTENCE_END = /[.!?](?=\s|$)/g;

/** The sentence of `text` that holds the character at `at`. */
function sentenceAt(text: string, at: number): string {
  let start = 0;
  let end = text.length;
  for (const { index } of text.matchAll(SENTENCE_END)) {
    if (index < at) start = index + 1;
    else {
      end = index + 1;
      break;
    }
  }
  return text.slice(start, end).trim();
}

/** Every place `text` hits one of `rules`, in the order the rules are listed. */
export function wordingMatches(text: string, rules: readonly WordingRule[]): WordingMatch[] {
  return rules.flatMap(({ pattern }) =>
    [...text.matchAll(pattern)].map((match) => ({
      phrase: match[0],
      sentence: sentenceAt(text, match.index),
    })),
  );
}

/** Every safety note the files carry, on an entry or on one of its forms. */
export function safetyNotesOf(files: readonly SeedCompendiumFile[]): SafetyNote[] {
  return files.flatMap(({ path, entry }) => [
    ...(entry.safetyNotes
      ? [{ path, target: 'entry', text: entry.safetyNotes, toxic: entry.toxic === true }]
      : []),
    ...entry.variants.flatMap((variant) =>
      variant.safetyNotes
        ? [
            {
              path,
              target: variant.form,
              text: variant.safetyNotes,
              toxic: variant.toxic === true,
            },
          ]
        : [],
    ),
  ]);
}
