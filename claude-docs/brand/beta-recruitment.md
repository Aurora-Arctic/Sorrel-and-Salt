# Beta recruitment kit

Four drafts for the owner to send in person: a message to a practitioner, a message to a scholar, a one-page summary, and a feedback request. How the drafts are written, and what square brackets mean, is in [`README.md`](README.md).

## Open

- **The postal address on the practitioner email is not decided.** United States law requires a valid physical postal address on a promotional email ([`../email/promotional-consent.md`](../email/promotional-consent.md), "United States: CAN-SPAM", which also says which kinds of address qualify). The full practitioner email promotes the site, so it is not sent until the owner chooses the address. No other promotional email is sent until then either.

## The facts the messages rest on

Each draft states some of these. The home is where the fact is set; check it before sending.

| Fact                                                                                              | Home                                                                          |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| What a printed card or its link gives the person who accepts it                                   | The card landing page, `src/app/i/[token]/page.tsx`                           |
| How long a card lasts, and that a card can be marked **Beta Testers** when it is minted           | Staff help, "Minting Printed Cards" (`src/db/seed/help-content/staff.ts`)     |
| What a beta tester's first coven gets from the day the site starts charging                       | The card landing page                                                         |
| The standard trial                                                                                | [`../billing/subscription-models.md`](../billing/subscription-models.md)      |
| The read-only Observer seat in the Demo Coven that signing in gives                               | Terms of Use, and `CLAUDE.md`, "Domain invariants"                            |
| What is open to read without an account                                                           | About Us                                                                      |
| Where a problem is reported, and how soon the site says it replies                                | The card landing page and the support email, `src/emails/support-received.ts` |
| The Card Sign-Ups page, which lists who has accepted a card and when, and downloads as a CSV file | Staff help, "Read Card Sign-Ups"                                              |
| The youngest age an account holder may be                                                         | Terms of Use                                                                  |

## Before sending: the rules on unsolicited email

This section is not legal advice. What the United States and United Kingdom regulators publish on promotional email is in [`../email/promotional-consent.md`](../email/promotional-consent.md), "The law, by regime". The United Kingdom's Information Commissioner's Office adds two points on mail sent to a business, in its guidance on electronic mail marketing and on business-to-business marketing:

- The email rule that asks for consent does not apply to a corporate subscriber, such as a limited company. A sole trader counts as an individual subscriber.
- A work address that names a person is still personal data, and that person can object to marketing.

What follows for these drafts is this kit's own reading, not a regulator's:

- **The practitioner message promotes the site**, so it carries a postal address and a way to opt out.
- **The practitioner message goes to people who know the owner or have asked about the site.** For a stranger at a personal address in the United Kingdom, the answer "yes, send it" comes first.
- **The scholar message asks for a correction and offers nothing.** It stays free of any invitation, so that it remains a request and not a promotion. It needs no card.

## Where to find testers and scholars

**Practitioners.** Start with people the owner knows. A community space has its own rule on promotion, and the rule differs from one to the next. These four rules were read from mirrored copies of the subreddits' rule pages, not on reddit.com, so check the live page before any post.

| Community             | Its rule on promotion                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| r/SASSWitches         | No self-promotion, surveys, or spam                                                                                                   |
| r/realwitchcraft      | No promoting your own content, group, or website, even when it is free                                                                |
| r/WitchesVsPatriarchy | Self-promotion is allowed under its vendor guidelines. A survey or a link to another community needs the moderators' agreement first. |
| r/Witch               | A monthly thread for self-promotion                                                                                                   |

**Scholars.** Four bodies publish the fields the Compendium draws on.

| Body or journal                                                                    | Field                                                  |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------ |
| _The Pomegranate_                                                                  | A peer-reviewed international journal of Pagan studies |
| _Folklore_, the journal of The Folklore Society                                    | Folklore and folkloristics, published since 1878       |
| _Journal of American Folklore_, from the American Folklore Society                 | Folklore, in the United States and beyond              |
| The European Society for the Study of Western Esotericism, and its journal _Aries_ | The academic study of Western esotericism              |

One paper shows the kind of scholar to write to. A 2024 study in the _Journal of Ethnopharmacology_ built a database of plant names that mention witches and the devil. It found that claims of witches using those plants are scarcely backed by first-hand historical sources.

## Message to a practitioner

**Short version**, to say or send to someone who already knows the owner:

> I am building Sorrel & Salt, a shared grimoire for a coven or a household. It keeps your ingredients, the stock in your jars, and your spells, beside a reference that shows where its lore came from. It is still being built, and I would value your eyes on it. May I send you an invitation? The Compendium is open to read at sorrelandsalt.com/compendium.

**Full version**, for email. It waits for the postal address ("Open", above).

> Subject: An invitation to Sorrel & Salt
>
> Hello [name],
>
> I am building Sorrel & Salt, a shared grimoire for a coven or a household. It keeps three things in one place: a reference on ingredients that shows where its lore came from, the stock in your jars, and the spells you make from them.
>
> It is still being built. I am asking a small number of practitioners to use it and tell me what goes wrong or gets in the way. [One sentence on why you are asking this person.]
>
> This link admits one person: [card link]. It gives you an account and the right to start a coven of your own. Once you are in, you can invite whoever you like. The link expires on [date].
>
> Sorrel & Salt is free for now. From the day it starts charging, your first coven gets three months free.
>
> If you would rather look first, the Compendium is open to read without an account at sorrelandsalt.com/compendium. Signing in gives you a read-only seat in the Demo Coven. The site is folklore and reference, not advice.
>
> Thank you for considering it.
>
> [Your name]
>
> [Postal address]
>
> If you would rather not hear from me about Sorrel & Salt again, reply and say so, and I will not write again.

## Message to a scholar

This message asks for a check of the sourcing.

> Subject: A request to check the sourcing of a folklore reference
>
> Dear [title and name],
>
> I run Sorrel & Salt, a site whose public Compendium records what books, traditions, and other sources say about ingredients used in folk magic. Every entry names its sources. Each page is its editors' reading of those sources and does not claim to be an authority.
>
> I am writing because [their work] bears on [entry or subject]. I would be grateful if you would read [one or two entry links] and tell me where the reading is wrong, thin, or resting on a poor source.
>
> You do not need an account. The Compendium is open to read, and a correction can come by reply or through the support form on any page. A correction with a source is the most useful thing you can send.
>
> Two things you should know before you read. The site is folklore and reference, not advice. And an entry does not yet record which tradition a piece of lore comes from, which is planned.
>
> With thanks,
>
> [Your name]

## One-page summary

For attaching to a message or handing over with a card.

> **Sorrel & Salt**
>
> [The tagline]
>
> **What it is.** [The lede]
>
> **The four parts.**
>
> - The Compendium: what exists. The ingredient reference, open for anyone to read, with the sources behind it.
> - Ingredients: what you have. Every jar, bundle, and bottle a coven keeps, and how much is left.
> - The Grimoire: what you make. The spells a coven has written and tried, and how each one turned out.
> - The Coven: who is with you. A circle with its own Ingredients and Grimoire, joined by invitation.
>
> **What it promises.** No advertising. No data sold. Nothing written on the site is used to train anything. No change to those promises without an email to every account first.
>
> **What a beta tester gets.** An account, the right to start a coven, and three months free for that coven from the day the site starts charging.
>
> **What we ask.** Use it for your own practice, and tell us through Support about anything that goes wrong or gets in your way. We reply within 5 working days.
>
> The Compendium is folklore and reference, not advice.
>
> sorrelandsalt.com

## Feedback request

Send this two weeks after a tester accepts a card. The Card Sign-Ups page shows the date each card was accepted.

> Subject: Two weeks with Sorrel & Salt: six questions
>
> Hello [name],
>
> You have had Sorrel & Salt for about two weeks. I would be grateful for your answers to six questions. A line or two for each is plenty.
>
> 1. What did you try to do first, and did it work?
> 2. Where did you get stuck or give up?
> 3. What did you expect to find that was not there?
> 4. Was anything in the Compendium wrong, unsourced, or unclear?
> 5. Would you keep your coven's records here? If not, what stops you?
> 6. How would you feel if you could no longer use Sorrel & Salt: very disappointed, somewhat disappointed, or not disappointed?
>
> You can reply to this message, or open Support from the footer of any page.
>
> Thank you,
>
> [Your name]

Question 6 is the test Sean Ellis published. His benchmark is that 40% or more answer "very disappointed", and he looks for at least 30 responses before he reads the figure. A first beta is likely to be smaller than that, so read the answers as words and not as a score.

## What not to say

- **Do not say the site is free.** Say it is free for now.
- **Do not promise that an ingredient or a spell does anything.**
- **Do not call the Compendium an authority.**
- **Do not send any of these as a mailing to every account.** The site must hold recorded consent before it sends a promotional email, and it does not record that consent yet ([`../email/promotional-consent.md`](../email/promotional-consent.md)).
