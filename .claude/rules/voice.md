---
paths:
  - 'src/components/**'
  - 'src/app/**/*.tsx'
  - 'src/emails/**'
  - 'src/lib/invitation-cards/**'
  - 'src/lib/site.ts'
  - 'src/lib/text.ts'
  - 'src/db/seed/help-content/**'
  - 'documents/**'
  - 'compendium/**'
---

# Voice rules

The long form of `CLAUDE.md`'s "Copy has one voice". `CLAUDE.md` wins over this file. These rules cover every string a person reads: a screen, a help entry, an email, a document, a printed card, and a Compendium entry. They do not cover docs, comments, or PR bodies, which follow `.claude/rules/writing.md`.

The traits behind the rules, the tone for each situation, and worked examples are in `claude-docs/voice.md`.

## Rules stated elsewhere

Each of these has one home. Read it there.

- Title case for buttons, headings, and field labels; bold control names; capital role names; the FAQ question style: `.claude/rules/components.md`, "Copy".
- The three fixed nouns, and "coven" on screens: `CLAUDE.md`, "Vocabulary".
- The Oxford comma, which covers screens and Compendium descriptions too, and "%": `.claude/rules/writing.md`.
- A Compendium description's length, spelling, and first sentence, and what a safety note may say: `claude-docs/compendium/compendium-seed/README.md`.
- A tradition is a people or a religion, never a region: `claude-docs/design/data-model.md`.
- Two sources that disagree, a safety note as a full statement, and a mixed safety note: `claude-docs/voice.md`, "Wording a Compendium entry".

## Plain

- **Keep a sentence under 25 words, with one idea in it.**
- **Use British spelling everywhere**: practise (verb), sceptical, centre, recognised.
- **Use straight quotation marks** in documents and help entries.
- **Spell out a negative contraction on the site**: "cannot", "did not", as the emails already do, since some readers misread "can't" as its opposite. A positive contraction such as "you'll" is fine. Five stay: the two FAQ questions in `src/db/seed/help-content/faq.ts`, `WRONG_PASSWORD` in `src/components/PasswordSection/two-factor.tsx`, `WRONG_CURRENT_PASSWORD` in `src/components/PasswordSection/index.tsx`, "If you can't scan it" in `two-factor.tsx`, and "can't" in `documents/code-of-ethics.md`.

## Sourced

- **In the Compendium the author is the subject, with a plain verb**: gives, calls, says, describes, adds, records, lists.
- **Every sentence that states an effect names its author.** A sentence before it that names the author is not enough.
- **Outside the Compendium, attribute a use** to the people, place, or source that records it.
- **Never promise an outcome in the site's own voice.** An ingredient or a spell never "will", "brings", "cures", or "guarantees".
- **Report a source's spell in the third person.** Do not address the reader as "you" or give the steps as commands.
- **A safety note names the source and states the hazard in one sentence**: "Kynes cautions that the bulbs are poisonous if eaten."

## Welcoming

- **"You" is the reader. "We" is the people who run the site.**
- **No exclamation marks.**
- **Assume nothing about the reader's faith, tradition, gender, or experience.** Write "members", not "fellow witches" or "sisters".

## Craft-grounded

- **On screens, in help, and in emails, the theme lives in the nouns only**: jar, cupboard, shelf, salt, kettle, threshold. A button says **New Spell**, not a mock-archaic line.
- **A printed card or a social post may draw on the hearth and the threshold**, as the card headlines in `src/lib/invitation-cards/copy.ts` do. It still uses no mock-archaic words and no emoji.
- **"Witchy", "magical", and "enchanting" are not selling words.**
- **The name is "Sorrel & Salt" wherever a person reads it.** The browser tab title alone says "Sorrel and Salt" (`src/lib/site.ts`).

## A little whimsical

- **Whimsy goes where the reader has room for it**: an empty list, the home page, a printed card.
- **It sits beside the plain sentence and never replaces it.** An empty Ingredients list reads "The shelf is bare. Add your first jar with Add Ingredient."; the plain sentence, "There are no ingredients yet.", is the same news without the play.
- **Never in a refusal, a failure message, a safety note, or a legal document.**

## A failure message

- **A failure message names what was not done, then says "Try again."**: "The spell was not saved. Try again." It has no "Please" and no apology. A caller builds the sentence with `notDone` (`src/lib/graphql-failure.ts`) and hands it to the mechanism as its `fallback`; the server's own message still wins. Where there is nothing to try again with, `notDone` takes the step in place of "Try again.".

## Capitals

- **Compendium, Ingredients, and Grimoire take a capital when they name a part of the site**: "the Compendium is open to all". A coven's own ingredients and grimoire, as things it holds, are lower case, and so is "coven". The help entries are the model.
- **Role names take a capital everywhere, the four legal documents included**: the Privacy Policy, Terms of Use, Code of Ethics, and Disclaimer. MC.75 writes the capitals into the documents' source files, and MC.71 publishes them.

## How people get in

- **The phrase is "by invitation"**: "Sorrel & Salt is by invitation." Not "invite-only" or "invite-gated" in anything a visitor reads.
