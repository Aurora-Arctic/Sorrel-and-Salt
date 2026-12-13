# Validation

Input is validated by Zod schemas that the form and the service both run
(M4.5). The form's resolver runs a schema before the mutation is sent, so a
well-behaved form never asks the server to reject what it could have caught.
The service runs the same schema again, because the browser is not the only
caller. There is one definition, so the two cannot disagree about what is
valid (DESIGN.md §7, "Errors").

## Where the schemas live

In each module's `validation/` directory, a third public surface beside
`index.ts` and `schema/*.ts` ([`modules.md`](modules.md), "The public
surface"):

Each module's `validation/` holds one file per input (`ingredient.ts`, `stock.ts`, `spell.ts`, `spell-step.ts`, `category.ts`, `category-group.ts`, `ingredient-form-value.ts`, `ingredient-form-group.ts`, `reference.ts` and so on); the exports are named `<Thing>Input`.

Each export is both a schema and, under the same name, the type of its parsed
output. A form sends `z.input<typeof …>`: its values as typed, unparsed, so
the service parses exactly what the resolver checked. The form's own values
can differ from that shape. `IngredientForm` keeps each list row as an object
for `useFieldArray`, and reshapes its values before the resolver sees them
([`components/ingredient-form.md`](components/ingredient-form.md), "What it
sends").

The schemas can't go behind the index. A client component imports them, and
once a module's index re-exports a service, it carries `server-only`. They
can't go in `schema/` either: that folder is drizzle-kit's glob and holds the
tables. So a validation file imports `zod` and dependency-free files, and
nothing else. Those files are `schema/units.ts`, `schema/ingredient-enums.ts`
and `schema/quantities.ts`, which the tables are built from too, so a closed
set or a column's shape is written down once, and these in `src/lib/`: `validation.ts`, the shared
shapes below; `citation.ts`, for the day pattern and the quotation marks the
reference formatter shares with the renderer; and `contrast.ts` and
`group-colors.ts` (kept apart so the validation schema reaches nothing but zod), the arithmetic `CategoryGroupInput` holds a colour to. A `.oxlintrc.json` override for `src/modules/*/validation/**` and
`src/lib/validation.ts` fails a runtime import of `server-only`, `postgres`,
`drizzle-orm`, anything under `src/db` or a service, and `next build` fails a
client bundle that reaches `server-only` however indirectly.

**Email addresses.** One schema, `EmailAddress` in `src/lib/email-address-schema.ts` (apart from the helpers in `email-address.ts` so first-load client code does not pull in zod), trims and lowercases the whole address, then checks the shape; every form and input schema that takes an address uses it, and the field's `format` is `emailFormat` in `email-address.ts`, the same trim and lowercase, so the box shows the address as it is saved. Support length limits (`SUBJECT_MAX_LENGTH`, `MESSAGE_MAX_LENGTH`, `PATH_MAX_LENGTH`) live in `src/modules/support/validation/limits.ts`, which client code may import; the service imports the same numbers.

## Raising the error

`src/lib/validation.ts` is the Zod half of MB.43's `ValidationError`. A service
calls `parseInput(schema, input)`, which returns the parsed value or throws a
`ValidationError` with one issue per Zod issue, path and message kept. The route
maps that to `fieldErrors` ([`graphql/errors.md`](graphql/errors.md), "Errors"),
and the form puts each one beside its field through `setError`. The adapter is
in `src/lib/` rather than `errors.ts`, so the error type stays free of any
schema library and a seed can throw one. It isn't in any one module, because
every module's schemas raise the same shape.

The messages are the user-facing text: an issue's message is what appears
beside the field.

The same file exports `RowId`, an id as Postgres's `uuid` type takes it. A
schema checks an id list with it, and a service checks an id it is about to
compare with a `uuid` column, since anything else is a driver error there.
`assertMembership` checks every `workspaceId` with it
([`db/membership-proof.md`](db/membership-proof.md#what-the-check-asks),
"What the check asks").
`requiredRowId(message)` is the same id as a form field takes it, missing
and malformed refused alike with the message saying what to choose: a
category's or a form's `groupId`, a deity's `traditionId`. It is
`RowId`'s shape rather than `z.uuid()`'s, which refuses the seed's
hand-written ids and so refused a parent the service would have found.

The text shapes every module shares are there too, so a message or
a rule changes in one place:

- **`requiredText`**: trimmed, and blank or missing refused with
  the one message, since a blank is missing rather than a wrong value.
- **`optionalText`**: trimmed, or tidied by `format` (a
  reference field's, below), and a blank taken as `null`, the absence a
  column's non-blank CHECK accepts. A filter has no column, and wants no
  value as `undefined`, so `CompendiumFilter` maps `null` itself rather
  than the helper hiding a second meaning of absent.
- **`curatedValueInput(noun)`**: a keeper-curated value's `name` and
  `description`, each `requiredText` saying the noun — "Give the sign a
  name", "Describe the tradition". Every vocabulary's schema is built on it
  (below).

## Size limits

Every text and every list an input can carry has a cap, so one large
request cannot slow the site. The caps are named constants, never a bare
number in a schema (`sorrel/schema-limits-are-named`).

- **Text.** `requiredText(message, format, limit)` and
  `optionalText(format, limit)` default to `TEXT_MAX_LENGTH`. A name or
  title passes `TITLE_MAX_LENGTH`, and a short list entry
  `LIST_ITEM_MAX_LENGTH`; all three are in `src/lib/text-limits.ts`. The
  cap is counted after tidying, and the refusal reads "Keep this to N
  characters or fewer" (`limitMessage`). `trimmedText(limit)` is the same for
  text a form sends whole, blank included.
- **Search text.** Text typed into a search box is capped at
  `SEARCH_TEXT_MAX_LENGTH` (200 characters, phrases and exclusions counted),
  also in `src/lib/text-limits.ts`. Every GraphQL field that takes search
  text refuses a longer one through `assertSearchText` in
  `src/lib/validation.ts`, called by the service. The one exception is
  `compendiumMatches(name)`, which is a name and takes `TITLE_MAX_LENGTH`.
  The screens cut before they ask, so a person never meets the refusal:
  - A list page whose address holds a longer search uses its first 200
    characters and says "The search uses its first 200 characters." under
    the box (`cutSearch` in `src/lib/search-cut.ts`, `searchOf` in
    `src/lib/search-params.ts`, and `SearchCutProvider` with
    `useSearchCutNote` in `src/components/Field/search-cut.tsx`). At exactly
    200 nothing is cut and nothing is said.
  - A type-ahead cuts what it sends and says nothing; the box keeps what was
    typed. The duplicate-name check cuts to `TITLE_MAX_LENGTH` with
    `cutText`.
  - Help search is separate: it reads only a question's first 20 words.
- **Lists.** `cappedList(item, limit)` is a zod array with a `.max()`,
  refused as "Keep this to N entries or fewer" (`countMessage`).
  `shortTextList()` is a list of short texts, at most `TEXT_LIST_LIMIT`. A
  module's own figures (`VARIANT_LIMIT`, `SPELL_STEP_LIMIT`,
  `DOCUMENT_BODY_MAX_LENGTH`, `HELP_BODY_MAX_LENGTH` and the rest) sit in
  its `validation/limits.ts`.
- **Arguments of a service with no schema of its own.** A service that took
  a bare list or text parses it through a schema in its module's
  `validation/` before it reaches the repository (`saveStock`, the
  duplicate and form suggestions, the held-in look-up behind the coven
  scope, `saveDocumentDraft` and the help `placeAll`).
- **The request.** The GraphQL route reads at most `REQUEST_BODY_MAX_BYTES`
  (`src/graphql/limits.ts`), set on Yoga's `maxRequestBodySize`, and
  answers a larger body 413 before parsing it.
- **Guards.** The lint rule `sorrel/zod-arrays-have-max` fails a zod array
  with no `.max()` anywhere under `src/`, bar the seed's own schemas, and
  `tests/guards/graphql-list-caps.test.ts` fails a GraphQL list argument or
  input field whose schema array has none. Neither keeps an allowance list.

## The two ingredient variants

Both take the same fields. Text is trimmed, and **a blank optional field is
an absence, not an error**: `''` or whitespace becomes `null`, which is what
a form sends for a field nobody touched. Only a blank _required_ field is
refused, and that is "required", not "blank". They differ only in
`nomenclature`:

- **`LocalIngredientInput`**, for the workspace tier. Only `name` is required.
  With no formal name and no kind, `nomenclature` becomes `none`, so story 29's
  one-field stub saves. A `null` kind counts as no kind. A formal name with no kind becomes `unknown`:
  the one kind that admits a name without claiming its system, where `none`
  would contradict the name and `botanical` is the silent guess §5 forbids.
- **`CompendiumIngredientInput`**, for the compendium tier. The admin must answer
  `nomenclature`, and `none` and `unknown` are answers.

Rules both variants enforce:

- **The kind↔name coupling**, in both directions, as the database CHECK does:
  `none` with a formal name is refused, any of the five named kinds without
  one is refused, and `unknown` takes either. Both are pathed to `canonicalName`, so the CHECK is never
  what a user sees.
- **`canonicalName`** is optional and trimmed, and a blank one becomes
  `null` — which the database CHECK on the column accepts, so a blank never
  reaches it. It has no format regex. The ingredient has no form of its own:
  each form is an entry of `variants` (below, and MB.222), and neither schema
  checks a variant's `form` against the curated vocabulary: on a coven's
  ingredient it is an autofill and not a constraint, and the compendium's
  check reads the database, so it is the service's (below). Whether a
  variant's `formId`, the curated form picked, names a curated form,
  and whether its `form` folds to that form's name, read the database too
  (DESIGN.md §5, `ingredient_forms`).
- **Folk names, within one ingredient.** `name` may not also be one of the
  same ingredient's folk names, pathed to `name`. One ingredient listing the
  same folk name twice, such as `["Cat's Claw", "cat's claw"]`, is refused at
  the repeat's position. Both comparisons are case-insensitive, matching the
  per-ingredient `lower(name)` unique index, so that index isn't what a user
  sees either. A blank folk name is dropped, not refused — but only after the
  repeat check, so an issue's position still counts the rows the form sent,
  blank ones included, and lands beside the right one. `celestialBodies`,
  `zodiacSigns` and `colors` drop blank entries the same way. A list left with no entries,
  `[]` or blanks alone, is absent like a blank text field and becomes `null`,
  so a cleared `celestialBodies` is stored as NULL rather than `{}`. Two _different_ ingredients sharing a folk name is untouched: §5
  wants it, since several plants claiming "Cat's Claw" is what is being
  documented.
- **Substitutes, each a link or a name** (DESIGN.md §5,
  `ingredient_substitutes`; MB.140). An entry is `{ ingredientId }` or
  `{ name }`, either half trimmed and blank as absent, and the schema holds it
  to exactly one, as the row's `num_nonnulls` CHECK does: both, or neither — a
  blank name included — is refused at the entry, and so is an id that is not a
  uuid. A blank entry is refused rather than dropped, unlike the text lists,
  so that a refusal the service makes after the parse still counts the
  entries the caller sent. The same ingredient linked twice, or the same name
  twice in any case, is refused at the repeat, the two partial unique indexes'
  keys, so neither index's 23505 is what a member sees. A name equal to a
  linked ingredient's label is not a repeat. The parse hands the service each
  entry as `{ ingredientId, name: null }` or `{ ingredientId: null, name }`;
  which ingredients a link may reach is the service's rule, since it reads
  other rows (["The workspace ingredient mutations"](graphql/schema.md)).
- **Deities, each a pick or a name** (DESIGN.md §5, `ingredient_deities`;
  MB.167). An entry is `{ deityId }` or `{ name }`, held to exactly one as a
  substitute's is, by the same rule (`linkOrNameRules`, each in its own nouns): both, neither, or a blank entry is refused at the entry
  rather than dropped, and so is a `deityId` that is not a uuid. The same
  deity picked twice, or the same name typed twice in any case, is refused at
  the repeat, the two partial unique indexes' keys; links to two same-named
  deities, and a typed name equal to a picked one's, are not repeats. Whether
  a pick names a curated deity, and which held pick a typed name keeps, read
  the database, so they are the service's
  (["Ingredient children"](db/ingredient-children.md)).
- **References, each an existing one** (DESIGN.md §7; MB.153). An entry is
  `{ referenceId, locator }`, the id required as `ReferenceLinkInput`'s `ID!`
  is and trimmed, the locator optional text, blank as none. A blank id, or one
  that is not a uuid, is refused at the entry rather than dropped, for the
  substitutes' reason, and the same reference twice is refused at the repeat
  whatever its locator, `reference_links_ingredient_unique`'s key. Which
  references an ingredient may cite is the service's rule, since it reads
  other rows. A new reference is not written through this field: the form
  creates it first, through `ReferenceInput` below, and sends its id.
- **Closed sets.** `nomenclature` and the entries of `elements` come from
  the pgEnums' lists, in `schema/ingredient-enums.ts`.
- **`elements` is a list of that closed set** (DESIGN.md §5): an array of the five, each entry
  refused at its position (`['elements', i]`) if it is not one of them,
  with "Choose one of the five elements". A repeat is refused at the
  repeat's position, the second occurrence, naming the element — "Fire is
  already chosen" — as a folk name's repeat is refused rather than dropped as
  a free-text list's is: the form's list offers only the elements not yet
  chosen, so a repeat comes from another caller, and refusing tells it so.
  Nothing is trimmed and no entry is blank, since an enum has neither, so a
  list left with no entries, `[]`, is the only absence, and
  `dropBlankEntries` turns it into `null` as it does an emptied text list.
  The list keeps the order chosen and is never reordered. A caller sending the old single `element` has it stripped like any unknown key.
- **`celestialBodies`, `zodiacSigns` and `colors` are lists** (DESIGN.md §5): free text, each entry trimmed, blank entries dropped by
  `dropBlankEntries` after the cross-field rules, and a list left with no
  entries `null`. A repeat but for case is refused at the repeat, blanks
  counted, as a folk name's is, though no unique index stands behind
  a list, so a list is never silently stored doubled. An entry is never
  reordered, since each list keeps the order entered. Neither schema has a single field left,
  so a caller still sending `planet` has it stripped like any unknown key.
- **Celestial bodies and zodiac signs are suggested rather than enforced**, like a
  variant's `form` and `deities`: anything trimmed and non-blank passes either schema.
  The project serves a wide range of practices, and any closed list refuses
  some of them. The suggestions are the keeper-curated `celestial_bodies` and
  `zodiac_signs` vocabularies
  ([`db/astrology-vocabularies.md`](db/astrology-vocabularies.md), "The
  astrology vocabularies"), and on a coven's ingredient an entry off them is
  as valid as one on them. A colour has no vocabulary and no suggestions.

**A compendium entry holds curated values alone**. After
`CompendiumIngredientInput` parses, `createCompendiumEntry` and
`updateCompendiumEntry` hold each variant's `form` and each deity to a pick of a live
curated row — a form under a live group, a deity under a live tradition —
held or not, so a curated value typed rather than picked is refused as an
uncurated one is (MB.167, which moved the rule onto the pick). Each entry of
`celestialBodies` and `zodiacSigns` is matched against the live curated rows, folded
as the suggestions fold, `lower(btrim(value)) = lower(name)`. Each value is
written in its row's spelling. A value refused is a `ValidationError` beside
it, `['variants', i, 'form']` or `['variants', i, 'formId']`, or `['celestialBodies', i]`, `['zodiacSigns', i]` or `['deities', i]`, the index the
entry had in what was sent, blanks counted, since the parse drops blank
entries and the form numbers its rows by what it sent. Every such value is
refused in one error, and each message names the list to add it to: `No
curated celestial body is called "Eris" — add it to the celestial body list first`. It is
not in the schema because it reads the database, and the schemas are `zod`
alone (above); `LocalIngredientInput`'s writes make no such check. Folk names
and colours have no list and are not checked
([`db/identity-model.md`](db/identity-model.md), "The ingredient identity
model").

**An ingredient's forms are `variants`**. Each entry is a whole
form, every field but `id` sent, as `IngredientVariantInput` declares it,
since an entry replaces the row it names: `form` through `requiredText`,
`""` and `[]` for none elsewhere, and the parse keeps them as sent, so what
it gives back is still an input the type takes. `resolvePicks` reads each
blank as none. Its `id` and `formId` must be uuids, beside each. Its lists
take the ingredient's own rules, run inside the form's schema so each issue is
pathed beneath it — `['variants', 1, 'substitutes', 0]`. Across the list, two
forms folding alike are refused at the repeat's `form`, and one id sent twice
at the repeat's `id`. A substitute anywhere may carry `substituteVariantId`,
one form of the ingredient it links: an id, and only beside a link, refused at
`['substitutes', j, 'substituteVariantId']`. Whether it is that ingredient's
form reads the database, so it is the service's. **A form's link names a
form**: a form stands in for a form, so a
variant's substitute with `ingredientId` and no `substituteVariantId` is
refused at `['variants', i, 'substitutes', j, 'substituteVariantId']`
(`formLinkRules`). The ingredient's own list may still link an
ingredient whole, and a name needs no form. Seeds write raw, not through the
schema, so a seeded link is not held to it. With no `variants` sent the
list is left absent, and the service reads it as no form, as an absent child
list always reads. The GraphQL input types require it, so through the
API a client sends `[]` for none.

The schemas describe a whole ingredient, as the form submits it on create and
on edit. A partial update would need its own schema: the local variant's
default would otherwise overwrite a kind the input merely left out.

**Both schemas take a list of forms.** "The two ingredient variants" here are the two input schemas, a coven's and the compendium's; the _variants_ DESIGN.md §5 adds are an ingredient's forms, which each schema takes as a list, `variants`. Each entry is a form, its pick and the fields a form carries, through `requiredText`, `optionalText` and `RowId`: two entries folding to the same form are refused at `['variants', i, 'form']`; a form's substitutes, references and categories take the rules above, pathed beneath it (`['variants', i, 'substitutes', j]`); and a substitute's `substituteVariantId` must belong to its `substituteId`. The compendium's form rule moves with it: each variant's form must be a curated pick, refused at `['variants', i, 'form']` or `['variants', i, 'formId']`. There is no top-level `form` or `formId`: every form rule is per variant ([`ingredients.md`, "An ingredient and its forms"](design-decisions/ingredients.md#an-ingredient-and-its-forms)).

## Stock

`StockInput` is what the stock mutations (M9.4) and inline row editing (M9.9)
write through. `quantityOnHand` and `lowStockThreshold` are numbers, nullable,
and refuse a negative value with a message. That rule is deliberately not a
CHECK constraint
([`db/stock.md`](db/stock.md#nullability-and-why-zero-is-not-the-same-as-nothing),
"Nullability, and why zero is not the same as nothing"). They also refuse
anything above 999,999,999.999, the most a `numeric(12, 3)` column holds,
which Postgres would otherwise refuse with a raw overflow. The ceiling is
computed from `schema/quantities.ts`, the same
precision and scale the two columns are built from, so the two cannot drift. `unit` is validated against `UNITS` from `schema/units.ts`, never
a second list. `unitDimension` is not input: the service derives it with
`dimensionOf`. `acquiredDate` is a calendar date, `YYYY-MM-DD`, through
`CalendarDay` in `src/lib/validation.ts`, so it is refused as a reference's
days are, with "Give the day as YYYY-MM-DD".

## References

`ReferenceInput` (MB.153; `validation/reference.ts`) is a reference as the
form submits it and the service parses it, mirroring the CHECKs MB.152 put on
`references` with a message on the field each is about, so no refusal surfaces
as a constraint name (DESIGN.md §5, "References"). `kind` is one of
`REFERENCE_KINDS`; `title` is required and non-blank; every other text field
is tidied by its `FORMAT_OF` entry and blank as absent, as the table's
non-blank CHECKs need. The text fields are one list, `REFERENCE_TEXT_FIELDS`,
read off `FORMAT_OF` in `reference-format.ts`, whose type is every
`CitationFields` key but `kind`, so a field the renderer gains and the
formatter lacks fails the type check; the schema is built from the list, with
`title`, `url` and the two days overriding it. `url`
is an absolute http(s) address a browser can follow, and `modified` and
`accessed` are calendar days, `YYYY-MM-DD` (`CalendarDay`). Per `kind`: a chapter, an
article and an entry each need their `container`, named as the kind names it
— "Name the journal this article is in"; a web page needs its `url` and its
`accessed` day; any other kind's `accessed` needs a `url`. One rule is the
form's rather than the table's, as MB.151 decided: a book needs the year it
was published. Each issue is pathed to its field, so a web page sent bare is
refused at `url` and `accessed` both.

## Categories

Every curated vocabulary's schema is `curatedValueInput` with its own noun,
extended where the vocabulary has more: a trimmed, non-blank `name` and
`description`, and no slug, which is derived from the name and dropped if
sent. `CategoryInput` adds a `groupId` as `requiredRowId` takes it,
refused with "Choose a group", and `DeityInput` a `traditionId`, refused
with "Choose a tradition". `IngredientFormValueInput` (M5.6a) is its shape for a form, with a
`groupId` as `CategoryInput` takes it; it has no `endRedirect`, since a form's rename moves no compendium entry's address.

`IngredientFormGroupInput` (M5.6b) is the shape alone, refused with "Give
the group a name" and "Describe the group"; so is `DeityTraditionInput`. `CategoryGroupInput` extends it with `color`, each a `#rrggbb` hex, case-insensitive and stored lower-cased,
refused otherwise with "Choose a colour, as a hex like #4e8bc2". Each is then
held to 4.5:1 against its own theme's harder surface, the dark card or the
light page, through `chipContrast` in `src/lib/contrast.ts`, and
refused at its own column with the ratio: "The light theme colour reads
2.99:1 on the light page — it needs at least 4.5:1". The ratio is cut to two
places rather than rounded, so a refused 4.499 never shows as 4.50. The check
is the schema's rather than the service's alone, so the form refuses before
the request; it reads nothing but the hex, so it stays client-safe. The pair is then held to one hue, to within 10° (`MAX_HUE_DISTANCE`, `src/lib/group-colors.ts`), or to two greys, and refused at `colorLight` otherwise; Zod runs that object-level check even after a colour has failed its own, so it speaks only once both colours have passed.

The celestial body and zodiac vocabularies share one shape:
`vocabulary/validation/astrology-value.ts` builds `CelestialBodyInput` and
`ZodiacSignInput` as the shape alone, each saying its own noun — "Give the
sign a name".
The spell adds its own schema when it lands.
