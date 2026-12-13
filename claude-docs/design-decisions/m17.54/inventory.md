# M17.54 inventory: "jar" as a spell's vessel

Facts are marked (graph) or (text search). Nothing here recommends a design.
Scope: the spell's own "jar". The coven's stock jars (inventory per ingredient form) are counted in section 3 only.

## 1. Spell model today

**Table `spells`** (`src/modules/grimoire/schema/spells.ts` L19-70) (graph + text search): id, workspaceId, title (nullable on a draft), intent, `jarDescription` (L30, column `jar_description`, free text), `sealWaxColor`, `moonPhase`, `dayOfWeek`, note, status (draft/complete), visibility (private/workspace), revision, audit columns. CHECK `spells_complete_has_title`. Index `spells_unaccent_trgm`.

- Migration `src/db/migrations/0086_spells-jar-description.sql` (+ `.ack.md`) introduced the column.
- **No field records a vessel, method, kind or type.** No enum for it either.
- `jarDescription` is free text and the seed already puts non-jar vessels in it: "A palm-sized muslin bag" (demo.ts L232, L459, L525; demo-coven-content.ts L176), "A saucer", "A wide bowl", "A small tin", "A bucket", "1 oz bottle", "2 oz spray bottle", "A thimble-sized pouch". Jar-type values: "4 oz jar", "2 oz jar", "8 oz jar". The rest are null.
- `moonPhase` and `dayOfWeek` are also free text (`validation/spell.ts` L25-26). `claude-docs/db/grimoire.md` L155: "there is no curated table of moon phases, days or wax colours".

**Related tables** (graph): `spell_steps` (ingredientId, variantId, name, form, quantity, unit, position, body; comments say "laid in the jar", "one custom name per jar"), `spell_categories` (spellId, categoryId; assigned only), `spell_workings`, `spell_working_participants`, `spell_working_deductions` (the deductions reference stock jars).

**Categories** (text search, `vocabulary/schema/categories.ts`, `grimoire/services/spell-reads.ts` L118-131): `categoryGroups` and `categories`, global and keeper-curated. A spell has assigned categories (`spell_categories` rows) and derived ones (`derivedCategoriesOf`, computed from the steps' ingredients, stored nowhere). They describe intent and correspondence (prosperity, protection). They do not record how or in what a spell is worked, so they do not do the vessel job today.

**Vocabularies** (text search): the vocabulary module holds astrology (celestial bodies, zodiac signs), categories and groups, deities and traditions, ingredient forms and form groups, form-group icons. There is no vocabulary for anything on a spell except categories. Vocabulary tables share `vocabularyColumns()` (id, name, slug, description, seedKey), are global, and are written through `curatedVocabularyWrites` (`vocabulary/graphql/astrology.ts`) and the services `curated-lists.ts`, `curated-values.ts`, `curated-writes.ts`. They attach to other things two ways: join tables (`spell_categories`, `ingredient_categories`) or names stored as text arrays (ingredient `elements`, `celestialBodies`, `zodiacSigns`, `colors`). So a new vocabulary could follow either pattern; none exists for a spell's vessel.

**Screens that show or edit a spell** (text search), all under `src/app/(shell)/coven/[slug]/grimoire/`:

- `(list)/page.tsx`, `(list)/drafts/page.tsx`, `(list)/grimoire-tab.tsx` (L252 passes `jarDescription`), `(list)/reads.ts` (L95-108), `(list)/{layout,new-spell-action,panels,skeleton,tabs,types}.tsx|ts`
- `[id]/page.tsx` (L125, L176 pass `jarDescription`), `[id]/{recipe-aside,recipe-supply,recipe-steps,recipe-correspondences,types,workings-read}.ts`
- `recipe-read.ts`, `types.ts`
- Components: `SpellBuilder` (create/edit dialog), `SpellRecipe` (detail), `SpellCard`, `SpellPreview`, `GrimoireList`, `FacetPanel`, `RecordWorking`, `SpellWorkings`.
- `duplicateSpell` in `services/spells.ts` L153 copies the spell (graph).

## 2. Spell hits

Change types: W = wording, R = rename of identifier or file, S = schema change.

### Screens and components

| file:line                                                                        | text or identifier                                                                                                                           | what the reader or code sees                                                                 | type                         |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------- |
| `src/components/SpellBuilder/values.ts:30`                                       | `SECTIONS = {... Jar: ['jarDescription','sealWaxColor','steps'] ...}`                                                                        | Section heading "Jar"; also `index.tsx` L176, L429, L540                                     | W + R                        |
| `SpellBuilder/index.tsx:546`                                                     | `label="Jar Description"`                                                                                                                    | Field label                                                                                  | W                            |
| `SpellBuilder/index.tsx:404`                                                     | `'Waiting for the jar to load'`; `jarReady`, `setJarReady`, `jarWaiters`                                                                     | Status text; state names for the steps loading                                               | W + R                        |
| `SpellBuilder/jar-details.tsx`                                                   | `aria-label="Jar Details"`, `JarDetails`, `SpellJar`, classes `jar-details`, `spell-jar`, `pickJarShape('spell','jar')`                      | Group name read by a screen reader; the jar drawing at the top of the section                | W + R (file and identifiers) |
| `SpellBuilder/steps/picker.tsx:233,238`                                          | `label="Add to Jar"`; badge `'In Jar'`; `ONE_OFF_TAKEN = 'This ingredient is already in the jar.'`; `inJar`, `jarSteps`, `compareJar` import | Combobox label, badge, error                                                                 | W + R                        |
| `SpellBuilder/comparison-panel.tsx`                                              | `compareJar`; tip "Assigned to this spell, and nothing in the jar carries it."                                                               | Chip tips                                                                                    | W + R                        |
| `SpellBuilder/inventory.tsx:109`                                                 | `Nothing in the jar yet.`                                                                                                                    | Empty state                                                                                  | W                            |
| `SpellBuilder/index.scss`                                                        | `.jar-details`, `.spell-jar`, `.spell-steps__in-jar`, `@use '../../scss/jar-motion'`, `jar-muted-stroke`                                     | Styling                                                                                      | R                            |
| `SpellBuilder/panels.scss`, `autosave.ts`, `types.ts`                            | `.jar-line__*`, `jarDescription` in the field list and GraphQL documents                                                                     | Styling, autosave payload                                                                    | R                            |
| `SpellRecipe/body.tsx:91`                                                        | `['Jar', jarDescription]`                                                                                                                    | Fact label on the recipe page, Quick Look and Preview                                        | W                            |
| `SpellRecipe/sections.ts:14`                                                     | `JAR_ID = 'spell-jar'`                                                                                                                       | Anchor id; it points at the "The Cupboard" aside (`index.tsx:94`), so the name is a misnomer | R                            |
| `SpellRecipe/types.ts:63,106`, `index.scss:471`                                  | `jarDescription`; comment "A spell with no jar, wax, moon or day"                                                                            | Type, comment                                                                                | R                            |
| `(list)/grimoire-tab.tsx:252`, `(list)/reads.ts:95-108`, `[id]/page.tsx:125,176` | `jarDescription` passed and read                                                                                                             | Data flow only                                                                               | R                            |

### Services, validation, GraphQL

| file:line                                                               | text                                                                            | sees                      | type                                       |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------ |
| `src/modules/grimoire/schema/spells.ts:30`                              | `jarDescription: text('jar_description')`                                       | The column                | S + migration                              |
| `grimoire/validation/spell.ts:23`                                       | `jarDescription: optionalText(trimEnds)`                                        | Input rule                | R                                          |
| `grimoire/validation/spell.ts:65`                                       | `'This ingredient is already in the jar.'`                                      | Error shown to the user   | W                                          |
| `grimoire/services/spells.ts:34`                                        | `SPELL_COLUMNS` includes `'jarDescription'`                                     | Column list               | R                                          |
| `src/graphql/schema.graphql` L2830, L2867, L3267, L2915                 | `jarDescription` on the type and two inputs; description "written for this jar" | The API                   | S/R; SDL snapshot test, `src/gql/` codegen |
| `grimoire/graphql/spell.ts:99,187,204`                                  | `jarDescription` field, description, input                                      | Pothos source for the SDL | R + W                                      |
| `src/db/repository/grimoire.ts` (and 4 other files, 28 whole-word hits) | not itemised; mostly `jarDescription` columns and stock lookups                 | Data access               | R (needs a closer read)                    |

### Seed

| file:line                                                               | text                                                                                                                                                                                                                                                                                                                                     | sees                                  | type           |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | -------------- |
| `src/db/seed/demo.ts:178,362,755,800,862,1106`                          | spell titles "Hearth Warding Jar", "Market Day Honey Jar", "Crossroads Choosing Jar", "Landlord Sweetening Jar", "Rent Coin Jar", "Quiet Nerves Jar"                                                                                                                                                                                     | Demo spell names in every environment | W (data)       |
| `src/db/seed/demo-coven-content.ts:128`                                 | "Doorway Protection Jar"                                                                                                                                                                                                                                                                                                                 | Demo spell name                       | W              |
| `demo.ts` (56 spells) and `demo-coven-content.ts`                       | `jarDescription: '4 oz jar'` etc.                                                                                                                                                                                                                                                                                                        | Vessel line on each spell             | W/data, then R |
| `demo.ts:184,190,207,379,630,1119`; `demo-coven-content.ts:129,135,140` | spell notes and steps: "Keep it upright once buried: a jar knocked over...", "Layer dry to damp, from the bottom of the jar up.", "...the whole point of the jar.", "Keep the jar under the till.", "Hold the jar in both hands...", "A jar for the doorway...", "Start with a clean, dry jar.", "Close the jar and set it by the door." | Authored spell text                   | W              |
| `demo-workings.ts:132,144,148`                                          | `HEARTH_WARDING_JAR`; note "A second jar for the cellar door."                                                                                                                                                                                                                                                                           | Constant name and working note        | R + W          |
| `src/db/seed/types.ts:137`                                              | `'jarDescription'` in a seed type                                                                                                                                                                                                                                                                                                        | Type                                  | R              |

### Help, documents, emails, cards

| file:line                                                                                                       | text                                                                    | sees                                                       | type                                    |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------- |
| `src/db/seed/help-content/articles.ts:266`                                                                      | "A spell has a title, an intent, a jar description, seal wax, steps..." | Help article                                               | W                                       |
| `articles.ts:274`                                                                                               | "fill in **Title**, **Intent**, **Jar Description** and **Seal Wax**"   | Help article                                               | W                                       |
| `articles.ts:276`                                                                                               | image alt "Hearth Protection Jar"                                       | Alt text                                                   | W                                       |
| `articles.ts:285-303`                                                                                           | "checked against your jars", "No jar", "nothing in the jar carries it"  | Mixed: the verdicts are stock, the last is the spell's jar | W (mixed)                               |
| `src/db/seed/help-content/staff.ts:293`                                                                         | "The theme lives in the nouns: jar, cupboard..."                        | Voice guidance for help authors                            | W                                       |
| `public/help/screens/spell-builder.png`, `spell-builder.dark.png`                                               | screenshots showing "Hearth Protection Jar", Jar section, Add to Jar    | Binary, not greppable                                      | re-shoot via `help-screenshots.spec.ts` |
| `documents/*.md`, `src/emails/*`, `src/lib/invitation-cards/copy.ts`, `src/app/(public)/about/placeholders.tsx` | no spell-jar hit (their "jar" is stock)                                 | none                                                       | none                                    |

### Styles and assets

`src/scss/_jar-motion.scss` (15 hits, mixin `jar-muted-stroke`), `_variables.scss` (21), `_mixins.scss` (4): shared with the stock shelf. `JarDrawing` and `pickJarShape` (`src/components/JarShelf`) are reused by `SpellBuilder/jar-details.tsx` for the spell's vessel drawing. No other image assets.

### Tests (text search)

- 55 files in src, tests and claude-docs mention `jarDescription` or `jar_description`; 27 of them are tests: page tests for the list and the detail page, 11 files under `tests/components/SpellBuilder/`, `SpellPreview` and `SpellRecipe` tests, four e2e specs (`help-screenshots`, `spell-print`, `spell-recipe-layout`, `stories/06-spell-preview`), six under `tests/modules/grimoire/`, `tests/support/fixtures/spell.ts`, `tests/support/fixtures/types.ts`.
- 18 files assert UI strings (exact list in section 7) ("Add to Jar", "Jar Description", "In Jar", "Jar Details", "Seal Wax", "Nothing in the jar"): `tests/components/SpellBuilder/{autosave,index,reorder,spell-dialog,step-text,steps}.test.tsx`, `SpellRecipe/index.test.tsx`, the list page test, and e2e `axe`, `reorder-move-reveal`, `spell-dialog-size` (group "Jar Details"), `spell-edit`, `spell-print`, `spell-quantity-input` (button "Jar"), `spell-step-move-mouse`, `spell-step-row-phone`, `step-row-stays-open`, `stories/06-grimoire.spec.ts` (Add to Jar at L47, L184, L261, L627; "nothing in the jar carries it" L344).
- Spell names ending "Jar" used as fixtures: `tests/support/fixtures/spell.ts:30` "Hearth Warding Jar"; `spell-duplicate.test.ts` L73, L125; `graphql/spell-duplicate.test.ts:30`; "Testing Jar", "Renamed Jar" (`graphql/spell.test.ts`, `spell-saves.test.ts`); "Measured Jar", "Unmeasured Jar", "Custom Jar" (`step-units.test.ts`); "Layered Jar", "Working Jar", "Hearth Jar", "Bare Jar", "Shared Jar" (`services/spells.test.ts`); "Testwort Jar" (`validation/spell.test.ts`); "Hearth Protection Jar" (`help-screenshots.spec.ts:104`).
- e2e SQL fixtures write `jar_description = '4 oz jar'` (`spell-print`, `spell-recipe-layout`).

### Docs

- `claude-docs/DESIGN.md`: L11 "composing spell jars", L371 story 57 "it goes in the jar and nowhere else", L402 story 80 "beside what goes in the jar" (spell). L78, L397, L794 are stock.
- `claude-docs/design/data-model.md` L14, L296, L309-314, L417; `claude-docs/db/grimoire.md` L10, L23, L54, L97, L101, L155-156; `claude-docs/db/demo-scenario.md` (Hearth Warding Jar, L5-8, L46-50); `claude-docs/design-decisions/grimoire.md` (39 hits, mixed; spell ones L65, L193-207, L236-246, L744-759); `claude-docs/components/spell-builder.md` (26 hits), `spell-recipe.md` (7), `spell-card.md` L7 (a role query by "Hearth Warding Jar").
- Voice rules name "jar" as a craft noun: `claude-docs/voice.md:14`, `.claude/rules/voice.md:54`.
- `claude-docs/tasks/v1/m17.md` L951: this task. Task docs are history, not for editing.

## 3. Stock hits (out of scope; counts and one example each)

Whole-word `jar|jars` (text search): src/app 11 files/55 hits; src/components 88/483; src/modules 23/110; src/graphql 1/28; src/db/seed 12/102; src/db/repository 5/28; src/db/migrations 8/11; src/emails 4/4; src/lib 3/4; tests 157/976; claude-docs 454 hits in 64 files; .claude 2/2. These totals include the spell hits above.
Largest stock-only places, one example each:

- `src/components/JarShelf` 7 files, 170 hits: `JarShelf` draws a jar per stock row.
- `src/components/JarLine`, `JarLines`: "jar-line" rows.
- `src/modules/ingredients` 13 files, 93 hits: `inventory_items` jars and stock verdicts.
- `src/modules/grimoire/services/plan-deductions*.ts`, `workings.ts`, `graphql/working.ts`: "what it took from the jars", `JAR_NOT_MEASURED`.
- `SpellBuilder/verdict-mark.tsx`: "The jar is empty...", "The jar holds less than this step needs."
- `SpellWorkings/index.tsx:50`: "Taken From the Jars".
- `RecordWorking/*`: "coven's jars".
- `src/lib/invitation-cards/copy.ts:65`: "the stock in your jars".
- `src/app/(public)/about/placeholders.tsx:31`: "Every jar, bundle, and bottle a coven keeps".
- `HelpWidget/role-permission-table.tsx:20`: "Add, Change or Throw Out a Jar".
- `tests/db/repository` 6 files, 103 hits; `src/db/seed/{coven-content,standard,demo-coven-content,demo-workings}.ts`: SALT_JAR, SEA_SALT_JAR.
- `src/db/seed/forms.ts:332`: ingredient form `Bottle`, description "A bottle, jar, vial or phial." (the ingredient's form, likely stock, see section 4).

## 4. Unclear hits (what is needed to decide)

- `SpellBuilder/steps/*` (`types.ts` `StepJar`, `JarRow`, `jar`, `jarUnit`; `values.ts` `jarOf`, `jarUnitOf`; `supply.ts`, `step-row.tsx`, `index.tsx`, `sortable.tsx`, `documents.ts`): these look up the coven's stock jar for a step, so stock by behaviour; but they sit inside the spell's Jar section and the docs call the whole set "the jar". Needs a decision on whether "jar" names the stock in these files.
- `picker.tsx` `inJar` and `jarSteps`: they test whether a form is already a step of the spell, so they mean the spell's jar, while the `stock` they sit beside means the stock jar.
- `compareJar` (comparison panel): compares assigned categories with the steps, so the spell's jar.
- `JAR_ID = 'spell-jar'`: points at the cupboard aside, a stock panel. Needs the owner to say which it names.
- `jarReady` state: means the steps have loaded, so the spell's jar.
- `.jar-line__*` classes inside `SpellBuilder/panels.scss`: stock lines drawn in the builder (a dead rule per design-decisions/grimoire.md L734).
- `articles.ts:285-303`: one passage mixes both meanings.
- `demo-workings.ts` `HEARTH_WARDING_JAR` is a spell id; `SALT_JAR`, `SEA_SALT_JAR` are stock ids. Same pattern, different meaning.
- `forms.ts:332` `Bottle`: ingredient form, probably stock; the owner decides.
- `public/help/screens/spell-builder*.png`: not greppable; contents known only from the help alt text and `help-screenshots.spec.ts`.
- `src/db/repository` (28 hits, 5 files) and `src/db/migrations` (8 files, 11 hits): not itemised line by line; `jarDescription` is in `repository/grimoire.ts`.
- `claude-docs/design-decisions/grimoire.md`: 39 hits, mixed. Not itemised past the lines listed in section 2.

## 5. Counts and commands

Run from the worktree root.

- `.tsx` under `src/app` and `src/components`, case-insensitive substring: `grep -rli jar src/app src/components --include='*.tsx' | wc -l` gives 59 (includes component names such as JarShelf).
- Same scope, whole word `jar` or `jars`: `grep -rilw 'jars\?' src/app src/components --include='*.tsx' | wc -l` gives 54. So the "54" figure is the whole-word count; the substring count is 59.
- All files, case-insensitive substring, excluding archive, node_modules and `src/gql`: 448 files, 3158 matching lines (`grep -rliI jar . --exclude-dir=archive --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=.git --exclude-dir=gql | wc -l`; lines by `grep -rihI jar ... | wc -l`, same exclusions plus `.reports`).
- Per-area whole-word counts: section 3. Per-area command: `grep -rliw 'jars\?' <dir> | wc -l` and `grep -rihw 'jars\?' <dir> | wc -l`.
- Files naming `jarDescription` or `jar_description` in src, tests and claude-docs: 55 (`grep -rl 'jarDescription\|jar_description' src tests claude-docs --exclude-dir=archive --exclude-dir=gql | wc -l`).
- Spell-side demo names ending "Jar": 7 (6 in `demo.ts`, 1 in `demo-coven-content.ts`).
- Seeded spells whose `jarDescription` is not a jar: 14 (section 7).

## 6. Section 4 itemised (text search)

Column `jar_description` was `jar_size` until migration 0086 (`ALTER TABLE "spells" RENAME COLUMN "jar_size" TO "jar_description";`).

**`src/db/repository`**: 5 files, 28 whole-word hits. 26 are stock; 2 are spell comments. No file names `jarDescription` or `jar_description`.

- Spell: `spells.ts:85` ("filtering after the fetch would leak a jar (rule 7)"); `spells.ts:119` ("a spell keeps what went into its jar", points at `claude-docs/db/spell-visibility.md`).
- Stock: `ingredients.ts:116, 425, 440-441`; `types.ts:631, 714-719, 900, 905-906`; `stock.ts:12,15,41,42,54,76,77,87,88,111,120,122,128`; `ingredient-facets.ts:74`.

**`src/db/migrations`**: 8 files, 11 hits.

| file:line                                                                                                                                                                                                                              | text                                                                   | scope |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----- |
| `0017_custom-spell-ingredients.sql:3`                                                                                                                                                                                                  | "a name written for this one jar"                                      | spell |
| `0017_custom-spell-ingredients.sql:19`                                                                                                                                                                                                 | "one ingredient per jar"                                               | spell |
| `0017_custom-spell-ingredients.ack.md:3`                                                                                                                                                                                               | layers                                                                 | spell |
| `0030_ingredient-lists.sql:12`                                                                                                                                                                                                         | "a spell still reads an ingredient deleted after it went into the jar" | spell |
| `0034_element-list.sql:13`                                                                                                                                                                                                             | same wording                                                           | spell |
| `0063_variant-children.ack.md:11, 25`                                                                                                                                                                                                  | spell_ingredients index; "The layer and stock indexes"                 | mixed |
| `0086_spells-jar-description.sql:1`                                                                                                                                                                                                    | rename `jar_size` to `jar_description`                                 | spell |
| `0086_spells-jar-description.ack.md:1,3,9,13`                                                                                                                                                                                          | rename sidecar, owner's call 2026-10-27, one PR                        | spell |
| `0090_retire-endangered-entries.sql:12`                                                                                                                                                                                                | "its jars keep showing"                                                | stock |
| Also naming the columns without the word "jar": `meta/_journal.json:611` (tag 0086), `meta/0145_snapshot.json:2678-2679` (`jar_description`) and `:2684-2685` (`seal_wax_color`), `0014_cooing_bug.sql:22` (creates `seal_wax_color`). |

**`claude-docs/db/grimoire.md`** (spell unless noted): L10 "an ingredient laid in the jar (a layer)"; L23 steps unique on `(spell_id, position)`; L40 working completion (stock); L54 "scopes the index to the one jar"; L73-75 unit fit against the coven's jar (stock); L97 "a name written for this one jar"; L101 layer and variant; L155 free-text columns incl. `jarDescription`, `sealWaxColor`; L156 stock and unit; L170 step views.

**`claude-docs/design/data-model.md`**: spell: L14, L148, L296 (spells columns), L309 (spell_steps columns), L311, L312, L313, L314, L417. Stock: L17, L292, L395. Unrelated: L7, L174.

**`claude-docs/design-decisions/grimoire.md`** (39 hits): spell side L65, L111, L193, L206-207, L236, L246, L744-759 (repeat forms, "once per jar", picker). Stock side L285-335, L384-433, L472-491, L544-551, L566-570, L320-322. Icon or label wording: L603 (D3 icons), L649 (D26 "Taken From the Jars"). L734 notes a dead `.spell-inventory .jar-line__name` rule in `panels.scss`.

**`claude-docs/components/spell-builder.md`** (26 hits), spell side: L3, L90, L108, L110-113 (Add to Jar, one-off, step save), L122-125 ("Add to Jar", "In Jar"), L129-137 (JarDetails, drawing, bands), L143-146 (comparison panel "in the jar"). Stock: L117-118, L166-167. L185 links a jar-shelf doc.

**`claude-docs/components/spell-recipe.md`** (7 hits): L39-40 ("The jar entries are Category Match, In the Cupboard..."), L58 ("the builder's two Jar aside panels"), L63, L68, L69, L70 (stock, verdict, cupboard).

## 7. Exact counts and commands (text search)

Run from the worktree root.

- Seeded spells: 61 = 56 in `src/db/seed/demo.ts` (`grep -c '^\s*intent:' src/db/seed/demo.ts`) + 5 in `demo-coven-content.ts` (`intent:` at L129, 146, 160, 175, 189). No other seed file defines spells.
- With a `jarDescription` value: 22 (20 in `demo.ts`, 2 in `demo-coven-content.ts`). Without: 39 (36 `null` in `demo.ts`, 3 with the key omitted in `demo-coven-content.ts`).
- Distinct values: 11 (3 jar values on 8 spells, 8 non-jar values on 14 spells).
  - Jar: "4 oz jar" 3 (`demo.ts:180,757`, `demo-coven-content.ts:130`); "2 oz jar" 3 (`demo.ts:364,802,1108`); "8 oz jar" 2 (`demo.ts:622,864`).
  - Not a jar: "A palm-sized muslin bag" 4 (`demo.ts:232,459,525`, `demo-coven-content.ts:176`); "A thimble-sized pouch" 2 (`demo.ts:677,1078`); "A small tin" 2 (`demo.ts:442,789`); "1 oz bottle" 2 (`demo.ts:347,880`); "A wide bowl" 1 (`:590`); "A saucer" 1 (`:293`); "A bucket" 1 (`:913`); "2 oz spray bottle" 1 (`:722`).
- Test files asserting a jar UI string (strings: Add to Jar, Jar Description, In Jar, Jar Details, nothing/already in the jar, Waiting for the jar, name 'Jar', spell-jar): 18.
  - `tests/app/(shell)/coven/[slug]/grimoire/(list)/page.test.tsx`
  - `tests/components/SpellBuilder/{autosave,comparison-panel,index,reorder,spell-dialog,step-text,steps}.test.tsx` (7)
  - `tests/components/SpellRecipe/index.test.tsx`
  - `tests/e2e/{axe,reorder-move-reveal,spell-dialog-size,spell-edit,spell-quantity-input,spell-step-move-mouse,spell-step-row-phone,step-row-stays-open}.spec.ts` (8)
  - `tests/e2e/stories/06-grimoire.spec.ts`
  - Correction: `tests/e2e/spell-print.spec.ts` asserts no jar string; it sets `jar_description = '4 oz jar'` by SQL (L83, L200). `tests/modules/support/services/support-views.test.ts` matches only a support subject `'Jar'`, so it is excluded.
- Test files using a spell name ending "Jar": 12.
  - `tests/components/SpellPreview/index.test.tsx` ("Squat Amber Jar", L82, L177)
  - `tests/db/repository/readable-spell-page.test.ts` ("Alder Jar", "Testing Jar", "Moon Jar")
  - `tests/e2e/help-screenshots/help-screenshots.spec.ts:104` ("Hearth Protection Jar")
  - `tests/modules/grimoire/graphql/{spell-duplicate,spell-saves,spell}.test.ts`
  - `tests/modules/grimoire/schema/spell-steps-schema.test.ts:131` ("Sweet Jar")
  - `tests/modules/grimoire/services/{spell-duplicate,spells,step-units}.test.ts`
  - `tests/modules/grimoire/validation/spell.test.ts:133`
  - `tests/support/fixtures/spell.ts:30`
- Seed spells with "Jar" in the title: 7 (`demo.ts:178,362,755,800,862,1106`; `demo-coven-content.ts:128`).
- Files naming `jarDescription` or `jar_description`: 55 (command in section 5); `src/db/repository` contributes none.

## 8. Seal wax (text search)

- Schema: `src/modules/grimoire/schema/spells.ts:31` (`seal_wax_color`); migration `0014_cooing_bug.sql:22`; snapshot `meta/0145_snapshot.json:2684-2685`.
- Validation: `validation/spell.ts:24` (`optionalText()`).
- Service: `services/spells.ts:35` (`SPELL_COLUMNS`).
- GraphQL: `graphql/spell.ts:100, 205`; `src/graphql/schema.graphql` L2838, L2870, L3270.
- Builder: `SpellBuilder/index.tsx:556-557` (`TextField name="sealWaxColor" label="Seal Wax" hint="Any colour, in your own words"`); `values.ts:22,30`; `types.ts:21`; `autosave.ts:17,74,136`; `jar-details.tsx:11,34` (comment: the seal wax colour is not drawn); `index.scss:379,397`; `index.stories.tsx:40,127`.
- Recipe: `SpellRecipe/body.tsx:81,92` (`['Seal Wax', sealWaxColor]` in the facts strip); `index.tsx:27,87`; `types.ts:64,107`; `index.stories.tsx:51`; `SpellPreview/index.stories.tsx:47`.
- Routes: `[id]/page.tsx:126,177`; `(list)/reads.ts:95,109`; `(list)/grimoire-tab.tsx:253`.
- Card: SpellCard has no hit. Print: the recipe facts strip (section 12).
- Seed: `demo.ts` 56 `sealWaxColor` keys (44 null, 12 set); `demo-coven-content.ts` sets none; type at `seed/types.ts:138`. Step bodies: `demo.ts:224` "Seal with black wax while it is still warm...", `demo.ts:357` "Strain into the bottle and seal it."
- Distinct seeded values: 9. Black 2 (`demo.ts:181,403`), Green 2 (`:710,865`), Blue 2 (`:575,1109`), Yellow 1 (`:645`), White 1 (`:348`), Red 1 (`:881`), Pink 1 (`:803`), Orange 1 (`:975`), Gold 1 (`:365`). Total 12.
- Help: `src/db/seed/help-content/articles.ts:266` ("seal wax"), `:274` ("**Seal Wax**").
- Docs: `claude-docs/db/grimoire.md:155`; `claude-docs/design/data-model.md:296`; `claude-docs/components/spell-builder.md:96,131`; `claude-docs/design-decisions/auth.md:3246`; `claude-docs/tasks/v1/mc.md:1063`; audit docs `claude-docs/audits/input-formatting.md:367`, `dry.md`.
- Tests: 24 files: `tests/app/(shell)/coven/[slug]/grimoire/(list)/page.test.tsx`, `.../[id]/page.test.tsx`; `tests/components/SpellBuilder/{autosave,categories-field,comparison-panel,delete-spell,index,reorder,spell-dialog,status-field,step-text,steps,visibility-field}.test.tsx`; `SpellPreview/index.test.tsx`; `SpellRecipe/index.test.tsx`; `tests/e2e/{help-screenshots/help-screenshots,spell-print,spell-recipe-layout}.spec.ts`; `tests/modules/grimoire/schema/spells-schema.test.ts`; `tests/modules/grimoire/services/{spell-duplicate,spells}.test.ts`; `tests/modules/grimoire/validation/input-caps.test.ts`; `tests/support/fixtures/{spell,types}.ts`.
- Seal wax with a non-jar `jarDescription`: yes, 2 spells, both bottles: Rosemary Remembering Oil ("1 oz bottle", White, `demo.ts:345`) and Rose Attraction Oil ("1 oz bottle", Red, `demo.ts:878`). The other 12 non-jar-vessel spells have no seal colour.
- Seal wax by vessel: jar vessel 5 (Hearth Warding Jar Black, Market Day Honey Jar Gold, Landlord Sweetening Jar Pink, Rent Coin Jar Green, Quiet Nerves Jar Blue); non-jar vessel 2; no vessel 5 (Blackthorn Binding Cord Black, Honest Words Candle Blue, Bright Muse Candle Yellow, Hearthstone Luck Charm Green, Study Candle Orange). 5 + 2 + 5 = 12.

## 9. Related words in spell scope (text search)

- vessel: 1 hit, `SpellBuilder/jar-details.tsx:34` ("Reuses the shelf's vessel; the seal wax colour is not drawn on it"). Other hits are stock. DESIGN.md: none.
- container: none in spell scope (`SpellBuilder/steps/index.tsx:87` is a DOM focus comment; DESIGN.md hits are Docker or CI).
- bottle: `demo.ts:347,880` ("1 oz bottle"), `:722` ("2 oz spray bottle"), `:357` (step "Strain into the bottle and seal it."). DESIGN.md: none. `forms.ts:332` "Bottle" is an ingredient form.
- lid: `demo.ts:452` ("Close the lid and leave it facing the way the trouble came."), `:815` ("Write the address on the lid."). Other hits are drawing code, stock. DESIGN.md: none.
- seal: `demo.ts:224,357` (step bodies); `help-content/articles.ts:266,274`; `jar-details.tsx:11,34`; `SpellBuilder/index.tsx:557`; `SpellRecipe/body.tsx:92`. DESIGN.md: none.
- fill: `demo-coven-content.ts:183` ("Fill the bag and stitch it closed."); `articles.ts:274` (verb); `jar-details.tsx:34` ("It fills with one band per ingredient step"). Other hits are unrelated (SVG `fill`, `suggest-field.tsx:10`, `save-on-close.ts:22`, `SpellCard/skeleton.tsx:3`).
- layer: seed `demo.ts:44-45, 83, 98-99, 187, 190, 202, 210`; `demo-coven-content.ts:102, 129, 136, 222`; `demo-workings.ts:139`; `coven-content.ts:82, 87, 98, 103, 296, 328, 345`; `seed/types.ts:106, 114, 123-124, 480`; `grimoire/schema/spell-steps.ts:30, 57`; `ingredients/schema/ingredient-variants.ts:45`. DESIGN.md: L365 (story 51 "Reorder ingredients, so layering sequence is recorded."), L529, L679 ("a layer reaches its ingredient's row"), L794. Docs: `claude-docs/db/grimoire.md:10`, `design/data-model.md:311`, `db/demo-scenario.md:7`. Other hits are UI layering (SpellCard `layers.tsx`, `frame.tsx`, `SpellPreview/index.tsx:15,86`) or authorization layers.
- shake: 1 hit, `demo.ts:664` ("Shake it out of the window once a week.", a spell note, not a vessel). `deities.ts:1061` and `JarLine/index.tsx:8` are unrelated.

## 10. Does step order mean layers? (text search; graph for importers)

- Answer: no code, label, help text or UI string says a step's `position` is its layer. Code treats `position` only as the order of steps.
- Storage: `schema/spell-steps.ts:40` unique on `(spell_id, position)` among live rows; `:39` comment says a reorder moves live rows through a scratch offset.
- Readers sort by it: `plan-deductions.ts:16`; `graphql/spell.ts:137` ("The recipe: every step in position order, instructions included."); `services/spell-correspondences.ts:48`; `services/spells.ts:179` (duplicate); `services/recipe.ts:142`; `services/step-views.ts:42`; `[id]/workings-read.ts:64`; `db/seed/coven-content.ts:461`.
- UI: `SpellBuilder/steps/step-row.tsx:110` and `SpellRecipe/body.tsx:140,147` pass `position={index + 1}` as the step number; `steps/index.tsx:133,139` announce "position N of M".
- Wording that does tie order to layering, all in docs and seed: DESIGN.md L365 ("layering sequence is recorded"); `claude-docs/db/demo-scenario.md:7` ("Layer order is the position in the `layers` array"); `seed/types.ts:123` ("Its `position` is its place in `SeedSpell['steps']`"); demo step body `demo.ts:190` ("Layer dry to damp, from the bottom of the jar up.").
- The jar drawing's bands are one per ingredient step in step order and are computed, not stored (`jar-details.tsx`).
- Graph: `spellSteps` is imported by `repository/spell-correspondences.ts`, `repository/spells.ts`, `repository/types.ts`, seed `coven-content.ts`, seed `types.ts`, `spell-working-deductions.ts`, `services/recipe.ts`, `services/spell-reads.ts`, `services/spells.ts`, `services/step-views.ts`, `modules/grimoire/types.ts` and six test files (graph). The graph does not show per-field reads; the list of `position` readers above is text search.

## 11. The drawing

- `pickJarShape` is `pick as pickJarShape` (`src/components/JarShelf/index.tsx:11`) of `pick(seed: string, form: string): JarShapeName` in `JarShelf/pick.ts` (text search). It hashes the folded `seed + ' ' + form` and takes it modulo the pool length. The pool is `BOTTLES` when `form` matches `LIQUID` (`/oil|tincture|essence|water|vinegar|syrup|extract|juice|elixir|infusion|hydrosol/i`), otherwise `JARS`.
- Shapes (11, `JarShelf/types.ts`, `shapes.ts` L134-144): `JARS` 7 (hex, mason, apoth, cork, clip, honey, cloth); `BOTTLES` 4 (bottle, flask, erlen, vial).
- `pickJarShape('spell','jar')` always returns `'mason'`: hash 852718266, modulo 7 = 1 (computed by hand with node; `fold` assumed to lowercase only, not re-run through the real `fold`).
- Does it change with input? The shape no: the arguments are constants. The drawing does: `JarDrawing({ shape, held, bands })` gets `held={null}` (no level) and `bands`, one colour per ingredient step (one-offs count, instructions do not), each the first category in a known group in listed order, else muted (`jar-details.tsx`). `jarDescription` and `sealWaxColor` do not affect it.
- Callers of `JarDrawing` (graph): `JarLine()` (`JarLine/index.tsx:28`), `Jar()` (`JarShelf/index.tsx:209`), `ShapeGroup()` (`JarShelf/index.stories.tsx:89`), `SpellJar()` (`SpellBuilder/jar-details.tsx:48`); re-exported in `.design-sync/index.ts:177`. `pickJarShape` is not a graph node by name; text search finds callers at `jar-details.tsx:48` and `JarLine/index.tsx:28`.
- Other spell screens: none draws a jar. A grep for `JarShelf|JarDrawing|pickJarShape|Jar[A-Z]` in `src/app/(shell)/coven/[slug]/grimoire`, `SpellCard`, `SpellPreview`, `SpellRecipe` and `GrimoireList` returns no hit (text search). So SpellCard, SpellPreview, SpellRecipe, the printed spell, the list's empty state and the loading skeletons draw no jar; only the SpellBuilder's Jar section does. `src/lib/share-card` draws the stock shelf only.

## 12. Print, search and facets (text search)

- Print: the printed spell is the recipe page printed with `window.print()` (`SpellRecipe/print-button.tsx:14`) under `src/scss/_print.scss` (rules behind `:has(.spell-recipe)`). The facts strip (`SpellRecipe/body.tsx:85-111`) prints `['Jar', jarDescription]` and `['Seal Wax', sealWaxColor]`, plus Moon Phase and Day, each only when non-blank. `tests/e2e/spell-print.spec.ts:83,138` set and assert it. The builder's jar drawing is not on the recipe page, so it does not print. There is no separate print route.
- Search: the `spells_unaccent_trgm` index (`0085_spells-unaccent-trgm.sql`, `schema/spells.ts:51`) is a GIN index over `unaccent_immutable("title") gin_trgm_ops` and `unaccent_immutable("intent") gin_trgm_ops`: columns title and intent. `jarDescription` is not indexed.
- Facets: `FacetPanel` has no `jarDescription` filter; its only jar hit is `FacetPanel/index.tsx:172`, a stock tip. `repository/spells.ts` and `services/spell-reads.ts` do not name `jarDescription` or `jar_description` in a search or filter.
