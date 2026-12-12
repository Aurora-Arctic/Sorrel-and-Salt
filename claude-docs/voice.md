# Voice

How Sorrel & Salt sounds, with the tone for each situation and worked examples, and the approved words for describing the site. The rules are `.claude/rules/voice.md`; this doc holds what helps a writer apply them.

Sorrel & Salt sounds plain, sourced, welcoming, craft-grounded, and a little whimsical. The theme lives in its nouns, and every claim about an ingredient names where it came from.

## The five traits

| Trait                       | What it means                                                                                                                                         | What it does not mean                                                                                             |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Plain, not mystical         | Say what a thing is and what happens, in everyday words.                                                                                              | Flat or cold. The fixed nouns carry the theme.                                                                    |
| Sourced, not authoritative  | Name the source and report what it says. In the Compendium the author is the subject of the sentence: "Cunningham gives", "Kynes adds", "Hall calls". | Hedging every sentence. Say what the source says once and move on.                                                |
| Welcoming, not gushing      | Speak to "you". Assume nothing about the reader's faith, tradition, or experience.                                                                    | Exclamation marks, hype, or flattery.                                                                             |
| Craft-grounded, not costume | Use the concrete objects of the practice: jar, cupboard, shelf, salt, kettle, threshold.                                                              | Mock-archaic or "witchy" language.                                                                                |
| Whimsical, not twee         | Let a little play in where the reader has room for it: a card headline such as "Knock Three Times", a line such as "They say you're expected."        | A joke in a refusal, a safety note, or a legal page. Whimsy sits beside the plain sentence and never replaces it. |

## Two registers

Screens, help, emails, documents, and the Compendium are plain. The nine printed invitation cards are warmer and shorter, with a headline from the hearth or the threshold, such as "The Kettle Is On" and "Salt the Threshold".

## Tone by situation

The voice stays the same and the tone moves with the reader's situation.

| Situation               | Tone                                                                        | Example                                                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Compendium entry        | Neutral and catalogue-like. The author is the subject.                      | "Cunningham gives tin to Jupiter and air and calls it projective, a metal of divination, luck and money." (Written before the Oxford comma covered entries.) |
| Safety note             | Flat and exact. The source and the hazard, and nothing else.                | "Kynes cautions that the bulbs are poisonous if eaten."                                                                                                      |
| Refusal                 | Calm. What happened, then what to change.                                   | "You cannot send a support request: you are timed out with no end date."                                                                                     |
| Failure message         | Brief. Names what was not done.                                             | "The spell was not saved. Try again."                                                                                                                        |
| Empty list              | The next step, with a little play where the list is the reader's own.       | "There are no groups yet. Add one with Add Group."                                                                                                           |
| Email from the site     | Plain and exact, in "we".                                                   | "We will reply within 5 working days, and we will email you when we do."                                                                                     |
| Invitation email        | Warm, brief, specific.                                                      | Heading "You Are Invited", button "Accept the Invitation".                                                                                                   |
| Help answer             | Instructional, in the second person, with control names in bold.            | "A private spell is seen by its author alone."                                                                                                               |
| Legal and ethics pages  | Firm and plain, with no softening.                                          | "Safety notes do not list every risk."                                                                                                                       |
| Printed invitation card | Warm and short. A headline from the hearth or the threshold, then one line. | "The Kettle Is On", then "Pour yourself a cup."                                                                                                              |
| Change announcement     | Direct. What changes, when, and whether the reader must act.                | "On 1 March the sign-in page changes. You do not need to do anything."                                                                                       |

## Before and after

Each "before" line was written to show a common mistake. None is from the site. Testwort is the invented plant the repository uses for its own examples. "[Author]" stands for the entry's real source.

| Before                                                                         | After                                                                                                                      | Rule it shows                                               |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Unlock the magic within and begin your enchanted journey today!                | Keep your ingredients, your spells, and your notes in one place, shared with your coven and no one else.                   | No selling words, no exclamation marks.                     |
| Mugwort will open your third eye and bring prophetic dreams.                   | [Author] links mugwort with dreams and divination.                                                                         | The author is the subject. Promise nothing.                 |
| Burn rosemary at your door to keep bad energy out.                             | [Author] records rosemary hung at a door as a ward.                                                                        | Record what a source says. Do not instruct.                 |
| To keep your job, eat the pecans slowly and hide the shells at your workplace. | [Author] gives a spell for keeping a job, in which shelled pecans are eaten slowly and the shells hidden at the workplace. | Report a source's spell in the third person.                |
| WARNING!!! Foxglove is extremely dangerous, never go near it!                  | [Author] says every part of the plant is poisonous if swallowed.                                                           | One sentence: the source and the hazard.                    |
| Lavender is completely safe to use.                                            | Leave the safety note empty.                                                                                               | A safety note records a hazard only.                        |
| Generally regarded as safe; avoid in pregnancy.                                | [Author] says to avoid it in pregnancy.                                                                                    | A mixed note keeps the hazard and loses the safe clause.    |
| For external use only.                                                         | [Author] says it is for external use only.                                                                                 | A safety note is a full statement, with its verb.           |
| Everyone knows testwort is sacred to Hecate.                                   | [Author] links testwort with Hecate.                                                                                       | The source is the authority, not the page.                  |
| Oops! The spirits are restless. Try again later.                               | The spell was not saved. Try again.                                                                                        | Say what happened. No joke in a failure.                    |
| Click "Create Coven" to begin.                                                 | Choose **Create Coven**.                                                                                                   | A control name is set in bold.                              |
| Ask one of our curators.                                                       | Ask one of our Curators.                                                                                                   | Role names take a capital.                                  |
| Hark, seeker! Thy grimoire awaits.                                             | The pages are blank. Add your first spell with New Spell.                                                                  | No mock-archaic language. An empty list says what to do.    |
| Welcome, fellow witches, to our Celtic herb library!                           | Welcome to the Compendium. It covers ingredients from many traditions, each named by its own people or religion.           | No assumed identity, fixed nouns, traditions named exactly. |

## Wording a Compendium entry

What each field of an entry holds, how it is sourced, and what stays out are in [`compendium/compendium-seed/README.md`](compendium/compendium-seed/README.md). How a sentence names its author is in `.claude/rules/voice.md`, "Sourced". These rules are the ones neither states:

- **Where two sources disagree, the description gives both, each with its author.**
- **A safety note is a full statement.** It is never a command, and never a fragment with no verb, such as "For external use only."
- **A mixed note keeps the hazard and loses the safe clause.** A note that would only say "safe" stays empty.
- **A figure takes "%", not "per cent"**, as everything written here does (`.claude/rules/writing.md`).

## What we say about the site

The approved words for describing Sorrel & Salt away from its own pages: on a profile, a card, a listing, or in a message. Use each as it is written here. The drafts built from them are in [`brand/`](brand/README.md).

- **The tagline** is the first sentence of `SITE_TAGLINE` (`src/lib/site.ts`). It goes everywhere a short line is needed.
- **The second line** is "What exists, what you have, what you make." It goes under the tagline on a poster, a card, or a profile.
- **The lede** is `SITE_LEDE` (`src/lib/site.ts`). It is the one-line description, and the sentence for the back of the printed invitation card. The card's back still carries an older sentence, `BACK_LEDE` in `src/lib/invitation-cards/copy.ts`, which the lede replaces in a task of its own.
- **The statement** sets the site beside what people use instead:

  > For a coven or a household that practises together, Sorrel & Salt is a shared grimoire. It keeps their ingredients, their spells, and a sourced reference in one place. Every Compendium entry names its sources, and what a coven writes stays with that coven.

  It says "every Compendium entry names its sources", not "every claim names a source", until MC.83's safety sentences with no source are sourced.

- **The 48-word description** is for a profile or a listing with room for a short paragraph:

  > Sorrel & Salt is a grimoire for covens. The Compendium is a public reference on ingredients, and every entry records where its information came from. Ingredients tracks what your coven has on the shelf. The Grimoire holds your spells and how they turned out. Accounts are by invitation.

- **The 160-word description** is for a listing or a page with room for two paragraphs:

  > Sorrel & Salt is a grimoire for covens and households who practise together. It has four parts. The Compendium is a public reference of ingredients. The site's Keepers and Curators write it. Every entry records where its information came from. Where a page cites a source, the source is the authority. Ingredients is your coven's own stock. It lists every jar, bundle, and bottle. It also shows how much is left. The Grimoire holds the spells your coven has written and tried. It records how each one turned out. The Coven keeps all of it shared with the people you practise with. It is shared with no one else.
  >
  > The site carries no advertising. It sells no data. Nothing written on it is used to train anything. Its pages are checked against the Web Content Accessibility Guidelines. Witches, folk practitioners, the curious, and the sceptical are all welcome. Accounts are by invitation. The Compendium is open for anyone to read.

### Positioning

The five parts of a positioning, in the order April Dunford's guide to positioning sets them out.

| Part                        | For Sorrel & Salt                                                                                                                                                                                               |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What people use instead     | A paper grimoire, a notes app, a stock list kept by hand, an unsourced list of correspondences, or a grimoire app built for one person. The paper and notes-app alternatives are assumed, not surveyed.         |
| What only Sorrel & Salt has | A source on every Compendium entry. A Toxic mark, and safety notes that never say an ingredient is safe. Stock that a working takes out of the jar. A coven that shares all of it, and no one else who sees it. |
| What that is worth          | A coven can check where a claim came from, knows what is on the shelf, and has a record of how each spell turned out.                                                                                           |
| Who cares most              | A coven or a household that practises together and wants its records shared among its members and private from everyone else.                                                                                   |
| The category                | A grimoire for covens.                                                                                                                                                                                          |

- **"Safety notes that never say an ingredient is safe" is true once MC.76 merges.** MC.76 rewrites each note that gave a safety class meaning "safe" as the restriction the class states.
- **Say "none of the three apps we checked", never "no other app".** The three are Grimoire, Neumoire, and Witchy Coven. None of their own pages mentions a source for its herb lore or a safety note, and two are built for one person. Three apps are a small sample.

### What the site is not

- **Not an authority on any tradition.** Where a page cites a source, the source is the authority.
- **Not advice.** The site calls itself folklore and reference.
- **Not a public feed.** A coven's ingredients and grimoire are seen by its members only.
- **Not paid for by advertising or by selling data.**

### The three messages

Each message is backed by something the site already says or does.

| Message                                       | Proof                                                                                                                                                                                                   | Where the proof is                           |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| You can see where the lore came from.         | Every Compendium entry records its source. An entry with no source stays on the Curators' work list. A Curator adds no claim without a source.                                                          | About Us, Code of Ethics                     |
| What your coven writes stays with your coven. | A private spell is seen by its author alone. A Keeper's or Curator's role reaches no other coven's ingredients or grimoire. No data is sold, and nothing written on the site is used to train anything. | About Us, Help, Terms of Use, Privacy Policy |
| The site is honest about what it is.          | It calls itself folklore and reference, not advice. It says safety notes do not list every risk. It names what is planned and not yet built. The owner emails every account before any promise changes. | Disclaimer, Code of Ethics, About Us         |

One sentence of the Code of Ethics carries the first message on its own: "Folklore without provenance is where appropriation hides".

### Who we speak to

About Us names the first three groups. Scholars and members of source traditions are added because the Compendium's sourcing matters most to them. Every account holder must be at least thirteen (Terms of Use).

| Audience                                  | Their first question                             | Lead with                                                                                                                                                                                           |
| ----------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Witches and folk practitioners            | Will this help my own practice?                  | Ingredients and the Grimoire: what is on the shelf, and how each spell turned out. Then privacy.                                                                                                    |
| The curious                               | What is this, and can I read it without joining? | The Compendium is open to read. Signing in gives a read-only seat in the Demo Coven. The Help pages hold a Glossary.                                                                                |
| The sceptical                             | Does the site claim any of this works?           | It records what sources say and makes no claim of its own. It is folklore and reference, not advice.                                                                                                |
| Scholars                                  | Are the sources real, and can I check them?      | Every entry cites its source. The page is the editors' reading, and the source is the authority. A correction with a source is the most useful thing to send.                                       |
| Members of a tradition the lore came from | Does the site take from closed practices?        | The Code of Ethics says a person's account of their own practice outranks the site's sources. Say plainly that entries do not yet record which tradition lore comes from, and that this is planned. |
