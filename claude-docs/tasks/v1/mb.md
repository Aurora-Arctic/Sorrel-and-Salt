## MB — Bugfixes and gap tasks

Closed tasks keep their heading only; the full text of each is in `claude-docs/archive/tasks-closed-waves.tar.gz`.

Work that was not in the original breakdown. `MB.*` ids exist so a defect or a missing dependency can be scheduled without renumbering an immutable ID.

**MB.206 — Repository: the two-tier read scope and the page pair, written once** · 3h

**MB.207 — Schema: the vocabulary columns, indexes and the sourced-entity registry from one place** · 2h

**MB.208 — Seed: one key reader, one actor publisher, one two-tier registry** · 2h

**MB.209 — Validation: one `requiredText`, one `RowId`, one link-or-name rule** · 1.5h

**MB.210 — Vocabulary and identity services: the curated write steps once** · 3h

**MB.211 — Ingredient writes: the child sequence and the input fields once** · 2h

**MB.212 — GraphQL transport: the resolver plumbing and the curated-vocabulary writes once** · 2.5h

**MB.213 — Auth, sign-in and mail: the provider roster once, the gates once** · 2h

**MB.214 — Categories and category groups refuse a blank description** · 0.5h

**MB.224 — Tests assert functional requirements: the rules, lint carries the architecture guards, harness tests go** · 3.5h

**MB.225 — `tests/db/`: catalogue sweeps once, seed content once, harness tests gone** · 2.5h

**MB.226 — Module schema and validation tests: shape once, behaviour particular to the table** · 3h

**MB.227 — Services, GraphQL, loaders and acceptance: one refusal per rule, the transport's half only** · 3.5h

**MB.228 — Component tests: the owner component once, no noun matrices, no presentation, no copy** · 4h

**MB.229 — Page, lib and email tests: no re-run of lib or e2e, no design pins, no copy** · 2.5h

**MB.230 — Playwright: duplicates of Vitest flows go, the build cache warms, the closing measurement** · 3h

**MB.231 — The repository's query helpers and predicates import one way, and the import-cycle lint rule covers `src/db/repository/`** · 1h

**MB.232 — The hand-written `scripts/*.d.mts` declarations go with the `tests/scripts/` files that read them** · 0.5h

**MB.233 — `DROP DATABASE … WITH (FORCE)` may end an autovacuum worker: the test role joins `pg_signal_backend`** · 0.5h

**MB.234 — The e2e build cache is saved from `staging`, so a pull request's Playwright job restores it** · 1h

**MB.215 — Ingredient variants: the model, the record and the re-scoped tasks** · 2h

**MB.216 — `ingredient_variants`, the fill, and identity on the formal name (schema)** · 4.5h

**MB.217 — A variant beneath stock, layers, categories, substitutes and references (schema)** · 5h

**MB.218 — Variants are read and searched** · 5.5h

**MB.219 — Variants are written** · 4h

**MB.220 — Identity is the formal name alone, and the form vocabulary reads variants** · 5.5h

**MB.221 — IngredientForm's Variants section** · 4h

**MB.222 — The form leaves the ingredient row: filters, list, SDL, seeds, fixtures** · 3.5h

**MB.223 — Drop `canonical_key`, `form`, `form_id` and what indexed them** · 1h

**MB.235 — Playwright restores the e2e build cache on a pull request and saves it only from `staging`** · 1h

**MB.236 — Four Playwright workers on the gate's 4-vCPU runner, kept only if measured faster** · 1h

**MB.237 — A Chromium-only e2e image on `node:26.6.0-bookworm-slim`** · 3h

**MB.238 — The `db` project's files that register no mock run without isolation, measured** · 4h

**MB.239 — Two tests that depend on the order of the tests in their file** · 1h

**MB.240 — The compendium seed: scope, sourcing rules, the candidate list and the library** · 3h

**MB.241 — `seed_key` on `ingredients`** · 1h

**MB.242 — `db:seed:compendium`, the guard, CI and a 14-ingredient pilot** · 6h

**MB.243 — The compendium seed: plants A to Cn** · 6h

**MB.244 — The compendium seed: plants Co to K** · 6h

**MB.245 — The compendium seed: plants L to Q** · 6h

**MB.246 — The compendium seed: plants R to Z** · 6h

**MB.247 — The compendium seed: resins, woods and other ingredients** · 5h

**MB.248 — The compendium seed: stones and metals** · 8h

**MB.249 — Close the compendium seed** · 17h

_Story:_ As the owner, I want the seeded compendium counted against the candidate list and every entry shown to be sourced, so that I know what the 614 became and what was left out.

Minted on 2026-10-11 with MB.240 ([`ingredients.md`, "A researched, sourced compendium seed"](../../design-decisions/ingredients.md#a-researched-sourced-compendium-seed)), the last of the ten. It starts after each shard's final part has merged, not merely after each shard's first PR: five shards, `plants-a-cn`, `plants-co-k`, `plants-l-q`, `plants-r-z` and `stones-and-metals`, merged as part 1 only, as each one's doc under `claude-docs/compendium/compendium-seed/` says, and only `resins-woods-and-other` is whole. It also starts after M14.1, which flags the entries a source calls poisonous, and counts the flagged entries and forms beside the seeded totals. It reconciles the seeded totals against `candidates.md`; gathers the six shards' "What is left out" sections into one view in the README; records the final count in the seed README and the wave file; confirms on staging that the admin compendium page's unsourced filter lists no seeded entry; and adds a note to the `SEED_SCENARIO` and `db:reset` docs that `npm run db:seed:compendium` populates a local compendium. Whether it stays separate or folds into MB.248 is open with the owner.

**From M14.10 it reads the markdown files.** `COMPENDIUM` and the TypeScript shards are gone: the tests above run over the `approved` files `loadCompendium()` returns, and a correction reaches staging as a file marked with `npm run seed:mark` (M14.7). The shard docs with the "What is left out" sections of the parts merged before M14.10 are in `claude-docs/archive/compendium-seed-shards/`; the parts after carry theirs in their pull request bodies.

**MB.249 may read `claude-docs/archive/compendium-seed-shards/`.** This is a one-off exception to the archive's rule that nothing reads it, which the owner granted on 2026-10-23, so that the close can count the entries the shard docs left out. No other task reads that folder.

**It checks the safety notes across every shard** (the owner, 2026-10-21). Two rules hold over the whole seed, and this task shows they do. A `safetyNotes` value records a hazard only: none, on an entry or a form, says the thing is safe, generally regarded as safe (GRAS), non-toxic or free of known hazards, and where a source says only that the field is empty. A note that mixes a safe claim with a hazard ("generally regarded as safe; avoid in pregnancy") keeps the hazard and loses the safe clause. And a note and the `toxic` flag agree: an entry or form whose note says it is poisonous, toxic or fatal if swallowed is flagged. Both can be checked by a test over the full `COMPENDIUM` rather than by reading: a note that makes a safety claim fails, whether or not a hazard sits beside it, while a phrase that states a hazard ("not safe in pregnancy") is not a safety claim and passes; and a note matching poison-wording on an unflagged entry or form fails. The task chooses the patterns and names their few exceptions in the PR body. Any entry an earlier part left in breach is repaired here, by the route the staging repair below takes, since the seed writes an entry once; the repair drops the safe clause from a mixed note and keeps the hazard text, and a note that only says "safe" becomes empty.

**It also deletes the adoption code and settles the `unaudited` citations** (the owner, 2026-12-12), as three stacked pull requests: the close-out, the adoption delete, and the citation audit.

- **The adoption delete.** `compendium/.converted-hashes.json` and the `--adopt` flag exist to give a stored hash to a row the TypeScript seed wrote. Production's forced run of 2026-10-30 and every staging run since print `adopted 0`, so no row is left to adopt. The pull request deletes the file, the flag in `scripts/db-seed.ts`, `.github/workflows/migrate.yml` and `.github/workflows/seed-environment.yml`, the adoption branch of `src/db/seed/compendium/update.ts`, the `ADOPTED` line and the `adopted` count in `src/db/seed/compendium/report.ts`, and their tests and doc sections. A row with no stored hash is still refused as `no baseline` unless the run is forced.
- **The citation audit.** Every citation whose `nameBasis` is `unaudited` (the files in `compendium/unaudited.txt`) is settled as `stated` or `resolved` from what its source prints, under the rule in `claude-docs/compendium/compendium-seed/README.md`, "Formal names", and its locator takes the name the source prints. A changed locator changes the entry's hash, so each changed file is marked for update with `overwriteEditor: true`. Nothing is guessed: a citation that cannot be settled from the source goes to the owner as a question. When none is left, `compendium/unaudited.txt` and `tests/db/seed/compendium/unaudited-baseline.txt` go, and the guard refuses `unaudited` everywhere.
- **Three source files that nothing uses are deleted**: `era-thakur-kullu`, `grieve-bindweeds` and `grieve-calamint`, under `compendium/sources/`. The seed never deletes a source's row, so no database changes. Three more that no entry cites stay, because each is still used: `powo-alisma-orientale` and `wikipedia-mango` are the `resolvedBy` of a citation, and `de-groot-religious-system-of-china-v6` is read by `tests/db/migrations/0116-print-encyclopedia-entries.test.ts`.

**What counts as a safety claim** (the owner, 2026-12-12). An AHPA "safety class 1" or "interaction class A" is a safety claim and comes out, with the hazard AHPA records kept. "Edible" is not a safety claim and stays, and "not edible" states a hazard. The task settles the Toxic mark for every entry or form its test finds, the owner deciding each one, the four that MC.69 once listed included. A note that says toxic only to horses, farm animals or fish does not earn the mark, so viper's bugloss loses its entry mark.

**Staging is brought back in line by marks and a forced seed run.** The seed changes a present entry only from a file marked with `npm run seed:mark`, and a forced run of "Seed an environment" (`.github/workflows/seed-environment.yml`, `force` on) also overwrites an entry a person worked on (`claude-docs/compendium/compendium-seed/README.md`, "Write-once, and how a correction lands"). The two MB.115 edits are in the files: no locator reads "s.v.", and Almond's Nut form names Apricot's Seed form. The task proves staging holds them with a forced dry run that lists no entry to update, and names that route in the PR body.

**The deploy re-seeds when a file the seed reads changes.** `.github/workflows/deploy.yml` re-seeds only when a file on its watch list changed. The list omits `src/db/seed/coven-content.ts`, which the compendium seed imports `identityOf` from, `src/lib/text.ts`, `src/lib/support-sender.ts` and `src/lib/system-actor.ts`. The task adds all four, with a test that fails when the seed imports a file under `src/db/seed/` or `src/lib/` that the list does not cover. A seed run already prints how many entries it inserted and skipped (`src/db/seed/compendium/report.ts`). An entry a deploy's seed adds shows at once, because the compendium cache key holds the deployment id (`src/lib/compendium-cache.ts`). A hand-started seed run does not deploy, so its changes can take up to `COMPENDIUM_REVALIDATE_SECONDS` (3600) to show, and `claude-docs/ci/deploy.md` says so.

**It closes the addendum too** (the owner, 2026-10-23). The roster widened to 1,111 rows (M14.14), and the reconciliation, the left-out view and the final count cover the addendum shards M14.16 to M14.21 as well, so it starts after each of their final parts has merged.

The hours were re-estimated on review on 2026-10-12, from 1: the staging repair, the deploy and seed changes and two more tests join the reconciliation. They remain an estimate.

Tests are written first:

- every seeded entry has at least one live `reference_links` row on its `ingredient_id`
- every row of `claude-docs/compendium/compendium-seed/candidates.md` has an `approved` entry file or is named in `compendium/left-out.md`, read from the two docs themselves
- no `safetyNotes` value, on an entry or a form, makes a safety claim (safe, GRAS, non-toxic, free of known hazards, an AHPA safety class 1 or an interaction class A), whether or not it also names a hazard; a phrase that states a hazard, such as "not safe in pregnancy" or "not edible", passes
- no entry or form is unflagged while its `safetyNotes` value says it is poisonous, toxic or fatal if swallowed
- the "runs after the standard scenario" test in `tests/db/seed/compendium.test.ts`, which runs `seedCompendium` once, runs it twice and asserts the second run inserts nothing
- every file the compendium seed imports under `src/db/seed/` and `src/lib/` is covered by the watch list in `.github/workflows/deploy.yml`

_Acceptance criteria:_

- Does the seed README record the candidate, seeded and left-out counts, the addendum shards M14.16 to M14.21 included, and do they add up?
- Does the seed README record how many entries and how many forms are flagged toxic?
- Does no `safetyNotes` value make a safety claim, with each mixed note keeping its hazard text?
- Is every entry or form whose note calls it poisonous, toxic or fatal if swallowed flagged `toxic`, or named in the PR body as an exception the owner decided?
- Are the tests above green over the `approved` files?
- On staging, does the keepers' compendium page list no seeded entry with "No Refs" on?
- On staging, does a forced dry run of "Seed an environment" list no entry to update, and does the PR body name that route?
- Are `src/db/seed/coven-content.ts`, `src/lib/text.ts`, `src/lib/support-sender.ts` and `src/lib/system-actor.ts` on the deploy's re-seed watch list?
- Does `claude-docs/commands.md` say that `npm run db:seed:compendium` fills a local compendium, beside `SEED_SCENARIO` and `db:reset`?
- Does `claude-docs/ci/deploy.md` say what a refused seed leaves behind, and that a hand-started seed run can take up to an hour to show?
- Is `compendium/.converted-hashes.json` gone, and does no file under `src/`, `scripts/` or `.github/workflows/` name `--adopt` or the manifest?
- Does no citation under `compendium/ingredients/` have `nameBasis: unaudited`, are `compendium/unaudited.txt` and its baseline gone, and does the guard refuse `unaudited` in any file?
- Are the three source files that nothing uses gone?
- Per-file coverage of the touched `src/` directories not below the previous run's `.reports/coverage/coverage-summary.json`, or the exception named in the PR body

**MB.250 — Retired into M14.14 on 2026-10-23.** The roster addendum it described is M14.14's work, widened by the owner from 614 to 1,111 rows. Its branch `feature/mb.250-compendium-roster-addendum` (commit 1c8ac0cbe) is superseded, and its mineral rule and notes were carried into the candidate list and `compendium/left-out.md`.

**MB.251 — Call the planets Celestial Bodies wherever a person reads them** · 3h

**MB.252 — The celestial bodies table and columns, beside the planet ones** · 5h

**MB.253 — Read and write celestial bodies under their own names** · 8h

**MB.254 — Drop the planet columns and view** · 2h

**MB.255 — The e2e session cookie never reaches a WebKit page** · 3h

**MB.256 — An unverified account loops on the email page after a link into the shell** · 3h

**MB.257 — The Coven Landing Shows a Blank Page Before Redirecting** · 3h

**MB.258 — The Edit Source Form Leaves Blank Space and Has No Close Button** · 2h

**MB.259 — ~~Category Chips Sometimes Show a UUID Instead of the Name~~** · **RETIRED 2026-10-16, not done**

**MB.260 — Admin Curated Lists Show No Updated Column** · 5h

**MB.261 — The No Refs Switch Cannot Be Toggled With Enter** · 2h

**MB.262 — Mail Shows Its Light Colours in Zoho Mail's Dark Mode** · 3h

**MB.263 — The Coven Links Still Stop on a Blank Page Before the Coven** · 2h

**MB.264 — The Admin Nav Folds Two Tabs on Refresh at Desktop Width** · 2h

**MB.265 — Admin Pages Fail Axe's Title Check Under Load** · 3h

**MB.266 — Curators Reach the Admin Curated Lists Again** · 2h

**MB.267 — Story 18 and the Sign-In Panel Test Pass Every CI Run** · 3h

**MB.268 — Seeded Users Are Verified** · 1h

**MB.269 — A Repeat Invitation Replaces the Pending One** · 3h

**MB.270 — The Search Sentence Types a Changed Term** · 1.5h

**MB.271 — The Back Link Returns to the Same Results and Place** · 3h

**MB.272 — A Click Anywhere on an Ingredient Card Opens Its Entry** · 2.5h

**MB.273 — Claude Design Previews Render in a Narrower, Shorter Frame Than Storybook** · 3h

**MB.274 — Seeded Compendium Content Stays Stale After a Deploy** · 2h

**MB.275 — Lint Warnings Pile Up Because Nothing Fails on Them** · 6h

**MB.1 — Fix prefers-reduced-motion facet swap in ThemeToggle** · 2h

**MB.2 — Fix sun facet swinging in on first paint in light mode** · 1h

**MB.3 — Fix Prettier formatting in `design-decisions/data.md`, "Neon branch strategy: persistent staging vs. ephemeral hotfix branches"** · 0.5h

**MB.4 — Stop destructive-ddl scanning non-migration changed files** · 1h

**MB.5 — Restore `users` foreign keys on `auditColumns`** · 2h

**MB.6 — Spell recipe view page** · 3h

**MB.7 — Application nav shell** · 16h

**MB.8 — Zod schema for spells** · 1h

**MB.9 — `ingredientsById` DataLoader** · 1h

**MB.10 — `usersById` display-name DataLoader** · 1.5h

**MB.11 — GraphQL field exposing the fuzzy duplicate service** · 1h

**MB.12 — Finish the secrets matrix and verify real OAuth sign-in** · 1h

**MB.13 — Stop branch skills setting the base branch as upstream** · 1h

**MB.14 — Key the per-worker test database off `VITEST_POOL_ID`** · 1h

**MB.15 — Delete the redundant smoke-check workflows** · 1h

**MB.16 — Correct the Postgres version across the live docs** · 1h

**MB.17 — Drop the dead `latest` tag from `build-db-image`** · 1h

**MB.18 — Give `build-db-image` the skip-if-exists check** · 1h

**MB.19 — ~~Move `drizzle-kit`/`drizzle-orm` off the `@esbuild-kit` advisory~~** · **RETIRED 2026-09-17, not done**

**MB.20 — Drop `@pothos/plugin-drizzle` from the GraphQL stack** · 1h

**MB.21 — Drizzle Studio for local development** · 1h

**MB.22 — Set up modern debugging tooling** · 8h (explicit exception to normal 1–2h sizing; see the minting note above)

**MB.23 — Playwright codegen for local development** · 2h

**MB.24 — Decide the RLS role split and read-path identity** · 2h · **merged, then superseded by MB.29**

**MB.25 — ~~Split the database roles so RLS applies to the app~~** · **RETIRED 2026-09-17, not done**

**MB.26 — ~~`withViewer`, the read-side identity wrapper~~** · **RETIRED 2026-09-17, not done**

**MB.27 — `vercel pull` ignores branch-scoped variables** · 1h

**MB.28 — Record the ingredient identity model in the design docs** · 1h

**MB.29 — Defer RLS to the public launch; make the second layer a `Membership` proof** · 2h

**MB.30 — Spike Better Auth's organization plugin for workspaces and invitations** · 2h

**MB.31 — Retire transcripts, the MW compression passes and `TASKS.csv`** · 1h

**MB.32 — Collapse the five check workflows onto one matrix** · 2h

**MB.33 — Ban runtime `drizzle-orm` outside the repository by lint** · 1h

**MB.34 — Hard-delete rows in the three join tables** · 2h

**MB.35 — Make category and form groups admin-curated data** · 2h

**MB.36 — Chip colour from the row, not the token** · 2h

**MB.37 — Restore the destructive-DDL gate as a checks leg, scope the local run to the branch** · 2h

**MB.38 — Move the two workshop guards into Vitest** · 1h

**MB.39 — Settle whether a job-level `if:` really renames a check** · 2h

**MB.40 — Custom one-off spell ingredients (schema)** · 2h

**MB.41 — Move Vitest tests into `tests/`** · 3h

**MB.42 — CI container jobs run against files the repo has deleted** · 1h

**MB.43 — Map service errors to GraphQL errors with field-level detail** · 2h

**MB.44 — ~~Release to `main`, then drop the coverage excludes MB.42 made dead~~** · **RETIRED 2026-09-19, not done**

**MB.45 — `vercel pull --git-branch` is rejected on the production target** · 1h

**MB.46 — CI cannot see what `vercel pull` actually returned** · 2h

**MB.47 — CI cannot read the Sensitive Vercel variables it needs** · 2h

**MB.48 — A destructive-DDL acknowledgement does not survive the release PR** · 3h

**MB.49 — `drizzle-kit` fails silently, so a bad `DATABASE_URL` has no cause** · 1h

**MB.50 — Make code comments concise; move the arguments into `claude-docs/`** · 6h

**MB.51 — Deduplicate the db-test harness, seed logic and image-build workflows** · 6h

**MB.52 — Admin user list page** · 2h

**MB.53 — Impersonate a user outside production** · 3h

**MB.54 — Set the account's email: prefilled from the provider, editable, verified before it counts** · 3h

**MB.55 — Scan both provider availability states in the e2e accessibility run** · 2h

**MB.56 — Rebuild the Asana board mechanism for the free Personal plan** · 6h

**MB.57 — Build the public entry page at `/`** · 2h

**MB.58 — The admin role ledger (schema)** · 1h

**MB.59 — Grant and revoke admin** · 3h

**MB.60 — Promote the primary admin at sign-in, from Google or Discord only** · 2h

**MB.61 — Scope first-party email verification and email invitations** · 3h

**MB.62 — The admin-role-change pause ledger (schema)** · 1h

**MB.63 — Pause admin role changes** · 2h

**MB.64 — Reduce root-folder clutter** · 2h

**MB.65 — Mail transport: Resend, the Mailtrap Sandbox and Mailpit over HTTP** · 2h

**MB.66 — Turn on Better Auth email verification, audited and session-bound** · 3h

**MB.67 — Provisional accounts: expire unverified rows and sweep them at the next callback** · 2h

**MB.68 — Promote the primary admin at first-party verification** · 1h

**MB.69 — `admin_invitations` schema** · 1h

**MB.70 — Invite an admin by email** · 4h

**MB.71 — Link a second sign-in method from the account page** · 3h

**MB.72 — Scope the mail's light-mode rules beneath the page cell** · 1h

**MB.73 — Serve Altair at `/api/graphql` in local development** · 1h

**MB.74 — Review Better Auth's plugin roster: what lands before launch, what waits** · 2h

**MB.75 — `rate_limits` schema for Better Auth's rate limiter** · 1h

**MB.76 — Pin Better Auth's rate limiter, OAuth token encryption and session lifetimes** · 2h

**MB.77 — Mark the last-used provider on the sign-in page** · 2h

**MB.78 — [RETIRED] OAuth proxy, so a hotfix preview can complete a real sign-in** · **RETIRED 2026-11-17, not done**

**MB.79 — Record subscription billing as a v2 feature and the Stripe plugin's fit** · 1h

**MB.80 — Re-scope the compendium as public and search-indexable** · 2h

**MB.81 — `ingredients.slug`, the pending-slug columns and the `retired_ingredient_slugs` table** · 2h

**MB.82 — Ingredient slugs: set on create, follow a rename, retire with a 308, hand over once confirmed** · 4h

**MB.83 — Public compendium chrome and proxy entries** · 4h

**MB.84 — robots, sitemap, page metadata and noindex off production** · 7h

**MB.85 — Story 63: a visitor reads the compendium without signing in** · 2h

**MB.86 — Restructure `src/` into domain modules with a guarded boundary** · 5h

**MB.87 — Split `src/db/repository.ts` into a `src/db/repository/` folder** · 2h

**MB.88 — One account page: name, email and sign-in methods** · 3h

**MB.89 — Move task tracking from Asana to GitHub Issues and Projects** · 11h

**MB.90 — Day 1 new developer guide, root `.env.example` and `npm run setup`** · 5h

_Story:_ As an engineer new to this codebase, I want one guide that orders what to read and a single command that sets up my environment, so that my first day goes on understanding the system rather than reconstructing how to start it.

A new engineer has no starting point. `README.md`'s "Local setup" is stale — it still says M0 is complete, that `npm run codegen` exits non-zero, and that the `standard` and `demo` seeds have not landed — and the eighteen subsystem summaries under `claude-docs/` have no reading order. The per-subsystem docs are strong; what is missing is the glue and a first-hour walkthrough.

**The deliverable is `claude-docs/day-1.md`**, readable in two to three hours including the doc sections it links to. Twelve sections in reading order — before you start, the first hour, how the site works, the repo map, dev tooling, tests, PR checks, deploys and branches, task tracking and skills, the rules you will trip over, and where to look next — each ending in a "Read next" line naming a verified section heading. It links out and holds nothing the other summaries do not, except the reading order and a request-flow diagram.

**Three structural changes ride in the same PR, because each shortens the guide:**

- A root `.env.example` naming every variable `src/` and `scripts/` read, with safe local values. `.gitignore`'s `.env*` line under `# Scratch` re-ignores it after the earlier `!.env.example` carve-out, so that line goes.
- `scripts/setup.ts`, wired as `npm run setup` and `make setup`: copy-if-absent of `.env.example` to `.env.local`, `Docker/.env.example` to `Docker/.env`, and the two `.vscode/*.example.json` files. It never overwrites.
- `tests/guards/env-example.test.ts`: every variable the code reads is a key in `.env.example` and every key is read somewhere, so the file cannot drift; `setup()` is proven on a temporary tree.

`README.md` loses its status block, and "Local setup" becomes `npm ci`, `npm run setup`, then `make docker-up` or "Reopen in Container", linking the guide. `claude-docs/README.md` gains a row, and CLAUDE.md's Commands table, `secrets.md`, `../testing/debugging.md` and `docker.md` each a line. The scoped plan — section budgets, verified heading names, the `.env.example` contents, the guard's design and the README fix table — is committed on the task's branch as its design-decisions record.

_Acceptance criteria:_

- `claude-docs/day-1.md` exists in twelve sections in reading order, each ending in a "Read next" line whose heading resolves; the guide is 2,500–3,500 words
- The guide links nothing under `claude-docs/archive/`, and does not use the word "catalog"
- `.env.example` names every variable the code reads and nothing it does not, enforced by `tests/guards/env-example.test.ts`; `.gitignore` no longer re-ignores it
- `npm run setup` in a fresh worktree copies four files, and a second run reports all four kept
- `README.md`'s setup section is current and links the guide; `claude-docs/README.md`, CLAUDE.md's Commands table, `secrets.md`, `../testing/debugging.md` and `docker.md` are updated
- `npm run pre-commit` and `npm run test:coverage` pass

**MB.91 — Make the planet and zodiac suggestion lists admin-curated vocabularies** · 2h

**MB.92 — `planets` and `zodiac_signs` schema** · 1.5h

**MB.93 — Seed the planet and zodiac vocabularies** · 1.5h

**MB.94 — Scoped suggestion fields for planet and zodiac** · 4h

**MB.95 — Admin planet and zodiac CRUD** · 2h

**MB.97 — A node Vitest project for the unit files that need no DOM** · 3h

**MB.98 — Gate runs stop when their PR is closed** · 1.5h

**MB.99 — Docker layer cache to the registry** · 1.5h

**MB.96 — Run the vitest job on Blacksmith** · 1h

**MB.100 — Raw SQL only where a rule or the planner needs it** · 3h

**MB.101 — One inserter for an ingredient and its children in tests** · 2h

**MB.102 — Board calls that defer to the Project's workflows and fit the rate limit** · 1h

**MB.103 — Reorder the Project's items into execution order** · 3h

**MB.104 — Rank the compendium search by word similarity, with the score on each edge** · 7h

**MB.105 — Page numbers on the compendium connection** · 4h

**MB.106 — Mark compendium entries New or Updated for 30 days** · 4h

**MB.107 — Drop the pending-slug columns MB.82 stopped declaring** · 1h

**MB.108 — Move type declarations into type-only files** · 8h

**MB.109 — Move the tests' type declarations into type-only files** · 5h

**MB.110 — Make spell layers soft-deletable** · 3h

**MB.111 — Carry the return path through the verification link** · 2h

**MB.112 — Give each Playwright worker its own server and database** · 2h

**MB.113 — Land an admin on the admin area after a sign-in with no return path** · 2h

**MB.114 — Design review: foundations** · 3h

**MB.115 — Design review: the admin area** · 30h

**MB.116 — Design review: the sign-in and account pages** · 8h

**MB.117 — [RETIRED] Design review: sign-in methods** · **RETIRED 2026-10-10, merged into MB.116**

**MB.118 — Design review: the site's mail** · 6h

**MB.119 — Design review: the coven and invitations** · 10h

**MB.120 — Design review: the public compendium and shared ingredient components** · 10h

**MB.121 — Design review: the workspace ingredients page** · 6h

**MB.122 — ~~Design review: the navigation~~** · **RETIRED 2026-10-12, folded into MB.7**

**MB.123 — Design review: the grimoire** · 11h

**MB.124 — Design review: error, loading and empty states, and the whole site** · 14h

_Story:_ As a user, I want errors, loading and empty pages to look as finished as the rest, and the whole site to feel like one thing, so that nothing looks broken.

Minted during M5.4, the last design review, once M11.10's error pages land (NO.2's images come after it, at the end of Wave 15, and check their own accessibility): the 403, 404 and 500 pages (M5.4, M11.10), which need one design whether Next draws them in the browser, as it does a thrown error, or on the server, as it does an unmatched URL (`../auth/README.md`, "The admin guard"); the empty states across sections; and a read of the whole site end to end for anything the section reviews left inconsistent.

A section review designs what the section's building tasks left at the tokens and mixins. It looks at every page and component in the section as built — in the workshop and the running app, in both themes, at desktop and at phone width (375px) — proposes the design as workshop stories and screenshots, and builds what the owner signs off, within the tokens, mixins and primitives MB.114 settles: a value that is not there becomes a token, never a raw hue or size (`styling.md`). Behaviour does not change; a defect found on the way is fixed if it is sub-hour and minted if not.

_Left by MB.116:_ `Notice` is the one way to show an error, a warning or a success sentence (`components/notice.md`), and `GENERIC_FAILURE`, "That didn't work. Please try again.", is the one sentence for a request that got no usable answer. The whole-site read checks against MB.116's copy register (`styling.md`, "Designing a section") and the browser baseline (`styling.md`, "Binding rules"). The not-authorized page already sits in `.page-frame`, the frame the 404 and 500 pages can share.

_Left by MB.115:_ `BusyButton` is the one busy state for a button. The `.data-table`, `.pager` and `.filter-row` primitives are on the Foundations story. Stacking order is still written as raw `z-index` values, one per component; a `$layers` map of them is this review's to make. Each admin table's first cell is still a `td`: making it a row header, `th scope="row"`, was held back from MB.115 because it changes what the tables' tests count as cells.

_Left by MB.119:_ Floating panels open at three widths: the coven switcher at 12rem with its list at 15rem (`$switcher-min-width` and `$switcher-list-min-width` in `WorkspaceSwitcher/index.scss`), and the account menu at 13rem. Settling on one width for a floating panel is this review’s to decide. `ConfirmedAction` still lives inside `UserList/`. Moving it into its own directory, with its CSS split out and its own story and doc, is this review’s too. So is one shared row of confirm and safe buttons for `ConfirmedAction`'s inner `Answers`, the modal's `ConfirmQuestion` and its `DiscardQuestion`, which each draw their own today. That row also replaces the five hand-written confirms the grimoire review found, each a `Modal` with a bold-name question, a `BusyButton` and a quiet Cancel: `SpellRecipe/delete-spell.tsx`, `SpellWorkings/delete-working.tsx`, `IngredientEntry/delete-entry.tsx`, and Make It Ours and Remove from Cupboard in `IngredientEntry/cupboard-writes.tsx`; they become one `ConfirmDialog` beside `ConfirmQuestion` ([`grimoire.md`, "Design review: the grimoire"](../../design-decisions/grimoire.md#design-review-the-grimoire)).

_Acceptance criteria:_

- The owner signs off the section's design, in both themes and at phone width, recorded as a comment on this issue
- No page in the section scrolls sideways at 375px, and its body copy keeps to the reading measure
- Contrast holds at 4.5:1 in both themes, and no raw hue or size is added outside `_variables.scss`
- Every page in the section is axe clean with visible keyboard focus, and its e2e specs and stories pass
- Accessibility: the 403, 404 and 500 pages, the skeletons and the empty states, and a read of the whole site pass an axe check in Playwright (`@axe-core/playwright`) in both themes. Each page also gets a keyboard-only and a screen-reader pass against WCAG 2.2 AA, and every failure found is fixed or filed as a task
- UX, with research: the review is backed by published UX guidance for error pages, skeletons, empty states and floating panels (for example Nielsen Norman Group, the GOV.UK Design System, the WAI-ARIA Authoring Practices and Baymard). Each change it makes or rejects names its source, in Chicago form. Wikipedia is acceptable; academic or practitioner sources are preferred
- Storybook and /design-sync: a separate agent, not the one doing the design review, updates every Storybook story that the review's changes affect, covering new states, changed props and removed variants (the stories follow the `States`-first convention). That same separate agent then runs `/design-sync`, so the Claude Design project matches, and every changed story grades `match` or `close`
- Each component's doc updates its Styling section, and its stories show the reviewed design
- The 403, 404 and 500 pages share one design, and a thrown one looks the same drawn by the browser as the unmatched 404 drawn by the server
- Every skeleton matches the layout it stands in for
- In the dark theme, the two-factor set-up QR code (drawn light-on-dark) scans in common authenticator apps (for example Google Authenticator, Microsoft Authenticator, 1Password)
- Every finding of the whole-site read is fixed or minted

**MB.125 — Categories on the ingredient writes** · 2h

**MB.126 — Grouped category picker in IngredientForm** · 3h

**MB.127 — Make deities an admin-curated vocabulary** · 2.5h

**MB.128 — `deities` schema** · 1.5h

**MB.129 — Seed the deity vocabulary** · 2h

**MB.130 — Scoped suggestion field for deities** · 2.5h

**MB.131 — Deity, planet, zodiac and substitute lookups in IngredientForm** · 3h

**MB.132 — Admin deity CRUD** · 2.5h

**MB.133 — Long list entries in IngredientForm** · 1h

**MB.134 — Make planet, zodiac sign and colour lists** · 1.5h

**MB.135 — List columns for planet, zodiac sign and colour** · 1h

**MB.136 — Read and write planet, zodiac sign and colour as lists** · 3h

**MB.137 — Drop the single planet, zodiac and colour columns** · 1h

**MB.138 — Let a substitute link an existing ingredient** · 3h

**MB.139 — `ingredient_substitutes` table, filled from the list** · 1.5h

**MB.140 — Read and write substitutes as links or text** · 3h

**MB.141 — Drop `ingredients.substitutes`** · 1h

**MB.142 — Cut the per-turn context: plugin, reporters, stale MCP** · 1h

**MB.143 — Split TASKS.md by milestone and wave** · 3h

**MB.144 — Slim CLAUDE.md into path-scoped rules** · 3h

**MB.145 — Split ../db/README.md by section** · 4h

**MB.146 — Split ../auth/README.md, ../ci/README.md, ../testing/README.md and ../graphql/README.md by section** · 3h

**MB.147 — One home per fact across the docs** · 3h

**MB.148 — A read inside a write runs on the write's transaction** · 3h

**MB.149 — Migrations give up a lock they cannot take** · 2h

**MB.150 — Combobox's × buttons move as a button does** · 0.5h

**MB.151 — Record the references model** · 2h

**MB.152 — `references` and `reference_links` tables** · 1.5h

**MB.153 — Read and write references on an ingredient** · 2.5h

**MB.154 — IngredientForm — References field** · 9h

**MB.155 — References section on the ingredient page** · 4h

**MB.156 — Seed the curated vocabularies' sources** · 6h

**MB.157 — Make element a list** · 1h

**MB.158 — List column for element** · 1h

**MB.159 — Read and write element as a list** · 3h

**MB.160 — Drop the single element column** · 0.5h

**MB.161 — Let an unknown classification carry a formal name** · 2.5h

**MB.162 — Hold compendium entries to the curated vocabularies** · 2.5h

**MB.164 — Show what a picked substitute is** · 2h

**MB.165 — Record the picked form and deities beside their text** · 2.5h

**MB.166 — Fill `ingredient_deities` from the list** · 1h

**MB.167 — Read and write the picked form and deities** · 6.5h

**MB.168 — Drop `ingredients.deities`** · 1h

**MB.169 — Show what a picked form and deity are** · 3h

**MB.170 — Reorder the ordered list fields** · 3h

**MB.171 — `seed_key` on the seeded tables** · 1.5h

**MB.172 — The vocabulary seeds key on `seed_key`** · 2h

**MB.173 — Refuse a migration older than its base's newest** · 2h

**MB.174 — Stop the list fields offering or adding a repeat** · 3h

**MB.175 — Scope Help and FAQ Articles: the Model, the Glossary, Sub Pages and Their Build Tasks** · 1h

**MB.176 — ~~Bug reports~~** · **RETIRED 2026-10-31, not done**

**MB.177 — Every admin holds `canCreateWorkspace`** · 2h

**MB.178 — Search and filter the admin categories list** · 1.5h

**MB.179 — Keep the test suite inside Postgres's connection limit** · 2h

**MB.180 — Test-layer ownership, and a per-file time budget in the PR comment** · 1.5h

**MB.181 — `IngredientForm`'s list field and closed sets tested as components** · 5h

**MB.182 — The reference panel and compendium mode on their own harness** · 1.5h

**MB.183 — Seeds: one reseed per file, the shared shape once** · 2h

**MB.184 — Guards share one scan; plan tests share one seed** · 1.5h

**MB.185 — The ingredients GraphQL files hold the transport's half** · 2.5h

**MB.186 — The vocabulary, identity and coven GraphQL files, the same way** · 1.5h

**MB.187 — Services own the rules; repositories own the mechanism** · 2h

**MB.188 — Catalogue sweeps once, and the auth module imported once per file** · 2h

**MB.189 — Config moves, the admin pages' half, and the closing measurement** · 1.5h

**MB.190 — ~~Release and main-sync PRs skip the gate's checks~~** · **RETIRED 2026-10-09, not done**

**MB.191 — The coverage provider chosen by measurement, istanbul against v8** · 1.5h

**MB.192 — A reseed of `standard` puts a deleted deity pick back at the end of its list** · 1h

**MB.193 — The workspace creation ledger (schema)** · 1.5h

**MB.194 — `user_privilege_changes`, the one privilege ledger (schema)** · 2h

**MB.195 — Privilege changes record themselves, with their route** · 3h

**MB.196 — Nothing declares the two old privilege ledgers** · 1.5h

**MB.197 — Drop `admin_role_changes` and `workspace_creation_changes`** · 1h

**MB.198 — One table mark replaces the state-ledger markers** · 2h

**MB.199 — Read the privilege ledger** · 2h

**MB.200 — The privilege ledger page** · 3h

**MB.201 — `invitations`, one two-tier table (schema)** · 2h

**MB.202 — Invitations are written and read by tier** · 2.5h

**MB.203 — Drop `workspace_invitations` and `admin_invitations`** · 1h

**MB.204 — The provisional-account sweep skips an account holding a privilege change** · 1h

**MB.205 — Warn before approving an unverified account for coven creation** · 1h

**MB.276 — An Admin's Compendium Edit Saves Whatever the Autosave Timing** · 4h

**MB.277 — The Unused Code Check Finds Nothing Left to Clear** · 4h

**MB.278 — The Gitflow Check Reads Pull Request Values Safely** · 1h

**MB.279 — Pages Carry Security Headers** · 3h

**MB.280 — Invitation Mail Is Limited per Sender** · 3h

**MB.281 — An Unverified Account Reaches No Workspace Data Through the API** · 3h

**MB.282 — The GraphQL Endpoint Refuses Cross-Site Requests** · 3h

**MB.283 — An Email Change Needs a Recent Sign-in and Tells the Old Address** · 4h

**MB.284 — Changing an Email Address Answers the Same Whether or Not It Is Taken** · 2h

**MB.285 — Compendium Entries Stay Pending After the Citation Wording Changed** · 4h

**MB.286 — Seven Cosmetic Faults in Loading, Spell Preview and Quick Look** · 7h

**MB.287 — A Production Deploy Rerun Fails at the Neon Snapshot** · 2h

**MB.288 — Bug Bash 2026-11-02: Ingredient Edits, the Formal Name Eyebrow and the Terms Screens** · 6.5h

**MB.289 — Crawlers Hit Blocked Links and Index Few Compendium Pages** · 6.5h

**MB.290 — Renaming or Deleting a Celestial Body or Zodiac Sign Misses Compendium Variants** · 3h

**MB.292 — A Database Error in a Page Query Is Reported as "Invalid Cursor"** · 1.5h

_Story:_ As a developer or keeper, I want a failed list query to report its real cause, so that a broken database or a bad value is not mistaken for a bad page cursor (the token that says where the next page of results starts).

`selectFrom` in `src/db/repository/select.ts` treats every Postgres data exception (SQLSTATE class 22) raised by a page query as a cursor that names no position in the list, and throws `InvalidCursor`, even when the request sent no cursor.

Found on 2026-11-09 on `/keepers/help/<id>`: the dev database lacked migration 0140, so `help_article_kind` had no `guide` value, `listKeeperHelpArticles` failed, and the page showed "Invalid cursor" instead of the refused enum value. Seen locally, signed in as a site keeper; it happens sometimes, whenever a page query hits a data exception that is not the cursor's. Steps to reproduce:

1. Use a local database that lacks migration 0140, so `help_article_kind` has no `guide` value.
2. Run the help branch's code and sign in as a site keeper.
3. Open `/keepers/help/<id>` for any help article.

Actual: the page errors with `InvalidCursor: Invalid cursor` from `selectFrom` (`select.ts:203`), though no cursor was sent. Expected: the real database error reaches the log and the error page; `InvalidCursor` is reported only when a cursor was sent and names no position in the list.

_Acceptance criteria:_

- A regression test fails before the fix: a page query with no cursor that hits a data exception rethrows the original database error, not `InvalidCursor`.
- A malformed cursor that Postgres rejects with a data exception still throws `InvalidCursor`, proved by a test.
- With a cursor sent, a data exception that does not come from the cursor's values rethrows the original error.
- The comment at `select.ts` above the check states the narrowed rule.

**MB.293 — Bug Bash: Fixes from Using the Site** · 5h

_Story:_ As anyone using the site, I want the small faults found while using it fixed, so that the site looks and behaves as intended.

A bug bash: six faults and one writing change, gathered into one task on the owner's call of 2026-11-09. Support in the user menu opening the Support dialog was raised too and is kept as it is, since `claude-docs/design-decisions/support.md` decides it.

Found on 2026-11-09 by the owner while using the site. Steps to reproduce, one per fix:

1. **Spell edit Delete.** Open a spell's edit page. Actual: the Delete Spell bin sits at the far end of the action row beside Save, Status, Visibility and the save status (`src/components/SpellBuilder/index.tsx`, `.form__aside` in `src/scss/_primitives.scss`), an awkward place. Expected: the bin sits apart from the save controls, in a place agreed with the owner before it is built.
2. **Salt behind the footer on a phone.** On a phone, open `/i/<token>` for an invalid or used card. Actual: the salt backdrop slides behind the footer. Expected: the salt is hidden, as it already is for a live card; the hiding rule in `src/components/Backdrop/index.scss` keys on `.card-landing`, which that page lacks.
3. **Curator page heading.** Open `/curator`. Actual: a group heading reads "Compendium" (`CURATOR_SECTIONS` in `src/components/AdminNav/sections.ts`). Expected: no "Compendium" heading on that page.
4. **More loses its name.** Open a coven or admin page whose link sits behind More. Actual: the More button shows that page's icon and label in place of "More" (`src/components/SectionNav/section-links.tsx`). Expected: the button still reads "More" and is marked as the current section.
5. **Signing out from a public page.** Sign out while on `/compendium`, `/help` or a legal page. Actual: the browser loads `/` (`src/components/AccountMenu/sign-out-button.tsx`). Expected: the same page loads again, signed out. Signing out from any other page still loads `/`.
6. **Needs Review colour.** Open a compendium entry marked Needs Review. Actual: the badge uses the red attention palette. Expected: it uses the ochre warning colour through a new badge palette, so the other attention badges stay red.
7. **Percent sign.** Prose writes "per cent" (`claude-docs/db/stock.md`, `claude-docs/design/data-model.md`). Expected: they use "%", and `.claude/rules/writing.md` says to use "%". The acknowledged migration sidecar is left as written.

_Acceptance criteria:_

- Each fix starts with a regression test that fails before it: a component test, or a Playwright test where the fault depends on layout or navigation; item 6 adds a `tokens.test.ts` row
- The Delete placement in item 1 is agreed with the owner before it is built
- Docs corrected: `claude-docs/components/section-nav.md` (item 4), `claude-docs/components/account-menu.md` (item 5), `claude-docs/styling.md` and `claude-docs/components/entry-marks.md` (item 6), `.claude/rules/writing.md` (item 7)

**MB.294 — Compendium Page 19 Fails and the Error Screen Shows No Error Number** · 3h

_Story:_ As a site keeper, I want every compendium page to open, and any error screen to show a reference number that goes with my bug report, so that a failure can be traced.

Found on 2026-11-10 by the owner on production, signed in as a site keeper. Opening page 19 of the compendium showed a "not available" screen. The screen showed no error number, and the bug report sent from it carried none. `src/app/error.tsx` and `src/app/global-error.tsx` show Next's digest and pass it to the bug form as `ref`; a screen with no digest shows and sends nothing. Steps to reproduce:

1. Sign in as a site keeper
2. Open `/compendium`
3. Page forward to page 19

Actual: a "not available" screen with no error number, and a bug report sent from it carries no reference.

Expected: page 19 lists its entries. If a page does fail, the screen shows a reference number and the bug report carries the same one (assumed).

The page-19 failure no longer reproduces. The likely cause, unproven, was a tab loaded before the 0.14.0 deploy failing to load code from the old build. The owner approved carrying the support request's new error-detail column in this task, rather than in a table task of its own.

_Acceptance criteria:_

- Every error screen except the 404 shows a reference number, and the submitted report carries the same one. The reference is Next's digest where there is one; otherwise the browser makes a short random one. The report also carries the error's name and message, which the bug form shows read-only, held to one shared length limit in the form and on the server
- Docs corrected: `claude-docs/components/compendium-list.md` if the pager's behaviour changes

**MB.295 — 1Password Saves the Login Under "Sorrelandsalt"** · 1.5h

_Story:_ As a member, I want my password manager to save my login under the site name, so that I can find it.

Found on 2026-11-10 by the owner on production. When 1Password offers to save a login, it names the entry "Sorrelandsalt". The passkey site name (`rpName` in `src/lib/auth.ts`) is already "Sorrel & Salt", so the name most likely comes from the domain or the page metadata. Steps to reproduce:

1. Signed out, open the sign-in page in a browser with 1Password installed
2. Sign in with an email and password

Actual: 1Password offers to save the entry as "Sorrelandsalt".

Expected: it offers "Sorrel and Salt". 1Password names a saved login from the page title only when the name in it spells out the domain letters, so a title with "&" falls back to the capitalised domain; the application name and the web app manifest make no difference (the owner tested each on static pages).

_Acceptance criteria:_

- A regression test that fails before the fix: the sign-in page title ends "Sorrel and Salt", and every page title writes the name that way, while share titles and page text keep "Sorrel & Salt"
- The cause found is stated in the PR body

**MB.296 — Emails Show the Wrong Fonts in Gmail** · 2h

_Story:_ As a member, I want emails to look like Sorrel & Salt in Gmail, so that they read as ours.

Found on 2026-11-10 by the owner on production. `src/emails/parts/layout.ts` loads the brand fonts with `@font-face`. Gmail does not load web fonts, so it falls back to whatever comes next in each font list, which is not a deliberate choice. Steps to reproduce:

1. Trigger any email (for example an invitation) to a Gmail address
2. Open it in Gmail on the web

Actual: the brand fonts do not show, and the fallback font is not one chosen for the look.

Expected: the brand fonts show wherever the email client loads web fonts; in Gmail, a chosen fallback font list close in look shows instead.

_Acceptance criteria:_

- A regression test that fails before the fix: every font family the email layout sets ends in a chosen fallback list of fonts Gmail can show
- Docs corrected: the email doc in `claude-docs/` names Gmail's limit and the fallback

**MB.297 — A Paused Keeper or Curator Can Be Assigned a Support Request** · 1.5h

_Story:_ As a site keeper, I want only keepers and curators whose access is not paused to be offered for assignment, so that no support request sits with someone who cannot act on it.

Found on 2026-11-10 by the owner on production. `assignSupportRequest` in `src/modules/support/services/staff.ts` checks the assignee's role but not whether their access is paused. Steps to reproduce:

1. Sign in as a site keeper
2. Pause a curator's access
3. Open a support request and assign it to that curator

Actual: the assignment succeeds.

Expected: the service refuses it with an explaining error, and the assignee picker does not offer paused keepers or curators.

_Acceptance criteria:_

- A regression test that fails before the fix: assigning a request by direct id to a paused curator, and to a paused keeper, is refused; the same test asserts the same user can be assigned once the pause ends, so it fails with the guard removed
- The assignee picker lists no paused keeper or curator

**MB.298 — Deploys Stop on Vercel's Daily Upload Limit** · 0.5h

_Story:_ As the site's owner, I want a deploy to upload the build as one file, so that a release with many changed files still ships.

Found on 2026-11-11 by the owner, deploying release 0.15.0. The Deploy step of `.github/workflows/deploy.yml` ran `vercel deploy --prebuilt`, which uploads every file of the build output separately, and Vercel's free plan refuses more than 5,000 uploads a day. Steps to reproduce:

1. Cut a release whose build changes about 1,600 files
2. Let `deploy.yml` run on it

Actual: the Deploy step fails with Vercel's "Too many requests" error, code `api-upload-free`.

Expected: the deploy uploads the build as one tarball and succeeds.

_Acceptance criteria:_

- A regression test that fails before the fix: every `vercel deploy` in `.github/workflows/` passes `--archive=tgz`, and the test first asserts it found the deploy command in `deploy.yml`
- `deploy.yml`'s Deploy step passes `--archive=tgz`
- `claude-docs/ci/deploy.md` says why the flag is there

**MB.299 — A Failed Migration Gives No Reason** · 3h

_Story:_ As the person deploying the site, I want a failed migration to print the database's error, so that I can fix the migration without guessing.

Found on 2026-11-11 on PR #1688 (`hotfix/mb.298-vercel-upload-archive` into `main`). The "Apply pending migrations" step of `.github/workflows/migrate.yml` runs `npm run db:migrate`, which is `drizzle-kit migrate`; drizzle-kit swallows the database's error and exits 1 with no message. On that PR the connection probe, `scripts/probe-database.ts`, passed first, then each of the three attempts failed in under a second against the hotfix preview's Neon branch (a throwaway database copy made for each preview), and the log said only "applying migrations..." and "Migrations failed on all 3 attempts." It happens on every failed migration and blocks whoever is deploying. Steps to reproduce:

1. Add a migration whose SQL Postgres refuses (assumed: for example, creating a table that already exists)
2. Push a branch whose `deploy.yml` run calls `migrate.yml` (for example, a `hotfix/*` PR into `main`)
3. Open the migrate job's "Apply pending migrations" step log

Actual: the log shows "applying migrations..." and then "Migrations failed on all 3 attempts.", with no database error, no statement, and no migration file named.

Expected: the log shows the database's error code and message, and which migration file failed.

_Acceptance criteria:_

- A regression test that fails before the fix: it runs the migrate command against the local test Postgres with a migration Postgres refuses, and asserts the output carries Postgres's error code and message and the failing migration's file name; it first asserts the earlier migrations applied, so it cannot pass on a database it never reached
- A successful run still records each migration in `drizzle.__drizzle_migrations`, so a rerun applies nothing and a database migrated by `drizzle-kit migrate` stays compatible
- Migrations still give up a lock they cannot take within 5 seconds
- The step still makes three attempts, and `tests/github/workflows/migrate.test.ts` still passes
- `claude-docs/db/migrations-and-scripts.md` ("A failed migration names its cause") and `claude-docs/db/expand-contract.md` ("The retry") say what prints the cause

**MB.300 — Anonymous Crawler Requests Run No Postgres Queries** · 12h

_Story:_ As the site's owner, I want a request with no session cookie to pull no data from Postgres, so that crawler traffic cannot use up the database host's monthly network transfer allowance and take the site down.

Crawlers request public pages that are never cached. Each render queries Postgres, and the result rows travel from the database host to the web host over the public internet, which the database host meters as network transfer. The routes carrying the traffic are `/sign-in`, `/compendium`, and `/compendium/ingredients/[slug]`.

Found on 2026-11-17, in production, signed out. It happens on every request. Steps to reproduce:

1. Make a production build and start it against local Postgres with `DEBUG_SQL=1`
2. With no cookie, request `/sign-in`
3. With no cookie, request `/compendium` twice
4. With no cookie, request one `/compendium/ingredients/[slug]` page twice

Actual: every one of these requests runs Postgres queries (assumed until the first measurement confirms it). In production all three routes are served 0% cached, and the project's monthly network transfer allowance is used up.

Expected: the `/sign-in` request runs no query, and the second request to each compendium page runs no query.

All traces run against local Postgres. No test traffic goes to production. Auth rate limiting, the hosts' dashboard settings, environment variables, and plans are not changed.

_Acceptance criteria:_

- A regression test that fails before the fix: a request to `/sign-in` with no session cookie runs no query, and a request to `/compendium` on a warm cache runs no query
- The query count and approximate row size are recorded, before and after, for `/sign-in`, `/sign-in?next=/coven/x`, `/compendium`, one `/compendium/ingredients/[slug]`, `/robots.txt`, `/sitemap.xml`, and `/llms.txt`, each requested with no cookie against a production build on local Postgres
- `src/app/sign-in/page.tsx` skips the session lookup when the session cookie is absent
- An anonymous render of `/compendium` and of `/compendium/ingredients/[slug]` runs no query on a warm cache; the compendium read is cached under the `compendium` tag, and every keeper or curator edit invalidates it on save
- Nothing that depends on the viewer (the user menu, Add Ingredient, per-user counts) is inside the cached render
- The `/compendium` list query selects only the columns its cards show, and pages through the cursor helper
- The repository's shared `selectFrom` and pager take an optional list of column names, and existing callers that give none read the whole row as before; `findCompendiumPage` reads only the cards' columns for the anonymous list, and `findCompendiumSlugs` only the columns the sitemap and `llms.txt` use
- Filter and facet links on `/compendium` are `rel="nofollow"` (no server-rendered one exists on the public page; the shared Quick Look link carries it), filtered variants carry `noindex` with their links followed, and `robots.txt` has no `Disallow` for them
- A Playwright spec requests `/sign-in` and a warm `/compendium` with no cookie, first shows the cold `/compendium` request does reach Postgres, and fails if either request ran a query
- `src/app/robots.ts` does not disallow `/sign-in` (it stays fetchable, so a crawler reads the page's `noindex`); the sign-in page carries `noindex`; `src/app/sitemap.ts` does not list `/sign-in`; `robots.ts` and `sitemap.ts` stay `force-dynamic` (a cached metadata route is prerendered at build, and the sitemap would query Postgres in the deploy build, which `claude-docs/ci/deploy.md` forbids); instead `next.config` sets `Vercel-CDN-Cache-Control: max-age=3600` on `/robots.txt` and `/sitemap.xml`, so Vercel's CDN keeps each for an hour per deployment (the sitemap can be up to an hour behind a keeper edit; `x-vercel-cache` going from `MISS` to `HIT` shows it on a deployment)
- The postgres.js client in `src/db/connection.ts` sets an `idle_timeout`
- The PR body reports the before and after measurements, which assumptions were confirmed and which were wrong, whether production's `DATABASE_URL` names the pooled host (the name only, never the value), and every anonymous request that still queries Postgres, with the reason
- The docs the change makes wrong are corrected in the same PR, under `claude-docs/`

**MB.301 — Help Search Shows Every Match a Page at a Time** · 3h

_Story:_ As a reader searching the help centre, I want the results a page at a time with a pager, so that I can reach every match however many there are.

The help search page, `src/app/(public)/help/search/page.tsx`, asks the search service `searchHelp` for one batch of at most `HELP_PAGE_LIMIT` results (200, in `src/lib/help-pages.ts`) and draws them all. It shows no pager and reads no page from the address. A search with more than 200 matches drops the rest, and nothing on screen says so.

Found on 2026-11-17, during the M17.7 design audit, on a local production build, signed out. It happens on every search. Steps to reproduce:

1. Start signed out, on a site whose help centre has more than 200 entries matching one word (assumed: the audit's seed has 43 matches for "coven")
2. Open `/help/search?q=coven`
3. Scroll to the end of the results

Actual: every match up to 200 is drawn on one page, there is no pager, and matches past 200 are not shown.

Expected: results come a page at a time with a pager, and every match can be reached.

_Acceptance criteria:_

- A regression test that fails before the fix: with more matches seeded than one page holds, a match past the first page cannot be reached from `/help/search`
- The search page reads its results through the numbered-page helpers the other pages use, and draws the shared `Pager` component; no new pager is written
- With more matches than one page holds, the pager's next page shows the following matches, and the last page shows the last match
- With one page of matches or fewer, no pager is drawn
- The page number and the search words are in the address, so a page of results can be reloaded, and paging works without script
- A reader sees only the help entries their audience allows on every page: a signed-out reader paging through never reaches a staff or Keeper entry, asserted with such an entry seeded
- The search page stays uncached and unindexed
- `tests/guards/pagination.test.ts` covers the page, with no exemption for it
- The help doc under `claude-docs/` that describes the search page's bounded read is corrected in the same PR

**MB.302 — Search Boxes Lose Typed Text, the Plus Lacks Its Coven Count, and "Used By" Notes Run Long** · 6h

_Story:_ As a coven member, I want search boxes to keep what I type, the plus to show how many of my covens hold an ingredient, and "used by" notes to stay short, so that these screens stop getting in my way.

Three bugs in one task, on the owner's call. Found on 2026-11-17, in production, signed in as a coven owner, as a member or viewer, and as a site admin. Not a hotfix.

**Search boxes lose typed text.** Steps to reproduce:

1. Sign in as a coven owner and open the coven's Ingredients list
2. Type "rose" in the search box and press Enter
3. Before the results arrive, type more, such as "mary"

Actual: when the results arrive the box goes back to "rose" and "mary" is lost. Every search box does this.

Expected: the box keeps everything typed, whenever the results arrive.

The filter row is remounted by a `key` on the searched text (`src/components/CompendiumList/filter.tsx`, `GrimoireList/filter.tsx`, `UserList/index.tsx`, `AdminCards/index.tsx`, `HelpOutline/index.tsx`), and `src/components/HelpSearchForm/index.tsx` overwrites its input when the searched text changes.

**The plus lacks its coven count.** Steps to reproduce:

1. Sign in as a member of two covens, where one coven holds an ingredient and the other does not
2. Open `/compendium` and find that ingredient's card; its plus button carries the number 1
3. Open the ingredient's own page: the coven ingredient page, the compendium entry page, or the Quick Look dialog

Actual: the plus button there carries no number.

Expected: the plus button carries the number of the viewer's covens that hold the ingredient, as the card's does.

**"Used by" notes run long.** Steps to reproduce:

1. Sign in as a coven owner and open the form that adds or edits an ingredient
2. Type in a lookup field whose suggestions carry a "Used by" note, such as Forms

Actual: each suggestion's note lists the name of every ingredient that uses it (`src/components/IngredientForm/suggestions.tsx`).

Expected: the note reads as a count, such as "Used by 12 ingredients", there and wherever else the same list-of-names note appears.

_Acceptance criteria:_

- Three regression tests that fail before the fix: text typed after a search is sent is still in the box when the results arrive; the plus on the ingredient page exposes the number of the viewer's covens holding the ingredient; a suggestion's note carries a count and no ingredient names
- Every search box keeps typed text: the compendium, ingredients, grimoire, help, and each keeper and curator filter
- The fix for the search boxes is one shared mechanism, not one per box
- The plus carries the count on the coven ingredient page, the compendium entry page, and the Quick Look dialog, counting every coven the viewer has a seat in, as the card does (`HoldingCount`, `src/components/AddIcon/holding.tsx`)
- The count reaches the page from `covensHolding` in `src/app/plus-covens.ts`; no other viewer's covens are counted
- Every list-of-names "used by" note becomes a count

**MB.303 — The Code Graph Builder Keeps Running When a File Is Named Like a Package** · 1.5h

_Story:_ As a developer in the dev container, I want the code graph builder to keep running and rewriting its graph, so that the graphify MCP server and the graph pages answer from the current code.

Found on 2026-11-19, locally, after `make docker-down` and a fresh dev container start. Not a hotfix: the dev container's graphify services are on `staging` only. Steps to reproduce:

1. Start the dev container's compose stack with an existing `graphify-out/graph.json`
2. Read the log of the `graphify-watch` service

Actual: `graphify-watch` exits with code 1 on every start and is restarted until its `on-failure` policy gives up. Its log warns that the node `dependency_cruiser` is minted by two files, `.dependency-cruiser.cjs` and the `dependency-cruiser` package, and refuses to write a graph that dedup would shrink.

Expected: `graphify-watch` stays running and its log shows a written graph.

graphify takes a file's node id from its path without the extension, and drops a leading dot, so `.dependency-cruiser.cjs` gets the id `dependency_cruiser`. The file's JSDoc type, `import('dependency-cruiser')`, mints a node for the package under the same id, and the file's node is dropped. The file then has no nodes in the graph, so every incremental build extracts it again and refuses again.

_Acceptance criteria:_

- A regression test that fails before the fix: no JavaScript or TypeScript file graphify reads has the node id of a package in `package.json`
- `.graphifyignore` leaves `.dependency-cruiser.cjs` out of the graph; the builder is not run with `--allow-dedup-shrink`
- `graphify-watch` stays running after a start, and its log shows a written graph
- `claude-docs/docker.md` says why a file named like a package is left out of the graph

**MB.304 — The Full PR Gate Runs on a Stacked PR's Top Layer** · 1.5h

_Story:_ As the owner, I want the full checks (build, Vitest, Playwright, and stories) to run on a stack of pull requests, so that a stacked change cannot merge without its tests having run.

Found on 2026-12-09, on stack #1878 (pull requests #1874–#1876). Not a hotfix: it breaks nothing users see on `main`. Steps to reproduce:

1. Link three pull requests into a native stack on `staging` with `gh stack link --base staging`
2. Edit or push to the top pull request

Actual: no `pr-gate` run starts on the top or middle pull request. The bottom one's run takes the `lower` role and runs only format, lint, and types.

Expected: the top pull request's gate starts, takes the `top` role, and runs the full checks over the whole stack's diff.

`.github/workflows/pr-gate.yml` starts only for a pull request whose base is `main`, `staging`, or `release/**`. In a native `gh stack` only the bottom layer has such a base, and the gate gives that layer the cheap checks. The top layer, which the gate gives the full run over the whole stack's diff, has the layer below it as its base, so the gate never starts.

_Acceptance criteria:_

- A regression test that fails before the fix, `tests/guards/pr-gate-trigger.test.ts`: it reads `pr-gate.yml` and fails unless the `pull_request` trigger covers a `feature/**` base as well as `main`, `staging`, and `release/**`
- `pr-gate.yml`'s `pull_request` trigger also fires for a `feature/**` base
- A pull request into a `feature/**` branch that is not in a stack takes the role `none` and runs the gate's normal jobs for its own diff
- After the fix merges, the top pull request of stack #1878 gets a full gate run with the `top` role, proved by the run's log, not by a test
- The gitflow check still passes for a stacked layer into a feature branch
- `claude-docs/review-workflow.md`, step 4, says the top layer's full run needs the trigger to cover `feature/**`, if it does not already

**MB.305 — A New Stack's First Gate Runs Ignore the Stack** · 3h

_Story:_ As the owner whose CI queue every gate run joins, I want each layer of a stack to be gated by its place in the stack, however soon after it was opened it joined the stack, so that a lower layer runs only the cheap checks and the top layer's run tests the whole stack.

Found on 2026-12-09, on `staging`, on the stacks for MC.51, MC.61, and MC.54. Not a hotfix: it breaks nothing users see on `main`. Steps to reproduce:

1. Make a task branch with three layers, with `gh stack init --base staging`
2. Open the pull requests with `gh stack submit --auto`
3. Open each layer's first PR Gate run, job `changes`, step "Find this pull request's place in its stack"

Actual: GitHub adds a pull request to its stack a second or more after it opens it, and the event that opened it usually carries no `stack`. On such a run the step prints `POSITION` and `SIZE` empty and decides the role `none`. A lower layer then runs the full gate (62 and 69 job-minutes measured, where a job-minute is one minute of one job's run time). A top layer is checked against its own files only: the top layer of MC.54, a docs layer, ran 11 jobs and ended green with none of the stack's code tested. Two pull requests opened by hand and stacked afterwards get no gate run from the stacking at all.

Expected: a lower layer gets the role `lower` and runs only the cheap checks (about 9 job-minutes). The top layer gets the role `top` and is checked against the whole stack's diff.

The gate reads a layer's place in its stack from the `stack` field of the pull request event (`.github/workflows/pr-gate.yml`, step "Find this pull request's place in its stack"), and that field is fixed when the event is made. GitHub sends a second `pull_request` event, with the action `stacked`, when a pull request joins a stack, and that event carries the stack. The gate does not listen for it.

_Acceptance criteria:_

- A regression test that fails before the fix: for a pull request whose event carries no `stack`, but which GitHub's API reports as layer 2 of 3, the role decided is `lower`; as layer 3 of 3 it is `top`, with the stack's base commit taken from the API's answer; for a pull request the API reports in no stack it stays `none`
- When the event does carry `stack`, the role comes from the event as it does today
- When GitHub's API cannot be read, the `changes` job fails; it never decides `none` on a doubt, since `none` on a top layer tests one layer and ends green
- `pr-gate.yml`'s `pull_request` trigger lists the `stacked` type, and `tests/guards/pr-gate-trigger.test.ts` fails without it
- A `stacked` run is in the pull request's concurrency group and cancels a run in flight, as a push's run does; it never stands down while the pull request is open
- A pull request that is in no stack runs the same jobs as it does today
- No layer is left with a head commit that no gate run has checked
- On the scratch repository, a stand-in workflow holding the gate's trigger types, its concurrency group, and its "Find this pull request's place in its stack" step shows, on three layers opened with `gh stack submit --auto`, the roles `lower`, `lower`, and `top` on each layer's last run, and on two pull requests stacked after they were opened, a run each with the roles `lower` and `top`; the PR body links the runs
- `claude-docs/ci/aggregating-workflows.md` and `claude-docs/review-poc/stacks.md` say what starts a run when a pull request joins a stack, that the event that opens a pull request may carry no stack, and that taking a stack apart starts no run, so a pull request removed from a stack keeps its last result until its next push

**MB.306 — The Slow Documents Test and the Flaky Header Fold Test Run Reliably** · 3h

_Story:_ As a developer opening a pull request, I want the gate's browser tests to fail only when my change is at fault, so that a failed or flaky run tells me something.

Found on 2026-12-10, on the gate runs of MC.54 and MC.60. Not a hotfix: nothing on `main` is known to be broken for a visitor. Not yet reproduced on a developer machine.

Two browser tests gave false signals on the gate. The disclaimer flow test in `tests/e2e/admin-documents.spec.ts` (three browser contexts and four accessibility scans in one test) runs at about the 30-second default limit on CI: 29.1 seconds on a run that passed, and over the limit twice on a run that failed. It has had a 60-second limit of its own since MC.54. The "keeps the bar to one line" test in `tests/e2e/header-fold.spec.ts` fails and then passes on retry for the compendium pages at a 200% root font, reporting controls of the bar that end past the window; the same cases for a coven page and the help page passed.

The header test's failure is in the test, not the app. The test sets the 200% root font and reads the bar once, as soon as the page has loaded, but the bar folds only after its script has hydrated and measured it, and refits on a font change from a `ResizeObserver` callback that React runs as a later task. Until the first measurement the bar is the server's unfolded one, whose controls run past a narrow window. With the browser's processor slowed sixfold (Chrome's CPU throttling), the compendium cases failed 23 of 60 runs with the same message as CI, and the bar's end block had no `data-fit` attribute, the mark of its first measurement, when the font was set in all 20 runs checked. Unslowed on a developer machine they passed 120 of 120. The fix waits for that first measurement before setting the font, and retries the bar's checks until the refit lands. Why only the compendium pages failed on CI is not known; a heavier page that hydrates later would fit what was seen.

_Acceptance criteria:_

- The cause of the header test's failure is written in this entry, with what showed it, before any fix
- If the cause is in the app (the bar is drawn before it has folded), the fix is in the app, and a regression test fails before it. If the cause is in the test, the test waits for the state it asserts. Either way: no fixed wait, no raised retry count, and no assertion removed
- The compendium cases of "keeps the bar to one line" pass 20 runs in a row on a developer machine with retries off
- The disclaimer flow is split along what it proves, and every assertion the one test made, the four accessibility scans included, is still made by one of the resulting tests
- The disclaimer flow's tests set no time limit of their own; the 60-second line is gone. The mail test's own limit in the same file is left as it is
- The Playwright configuration's time limit and retry count are unchanged

**MB.308 — The Help Editor Shows a Screenshot as an Empty Block** · 3h

_Story:_ As a Keeper, I want the help editor to show a help entry's screenshot, so that I can edit its alt text and a save keeps it.

Found on 2026-12-13 during MC.71. A help entry whose Body holds a screenshot shows an empty block in the Body editor at `/keepers/help`, so the screenshot's alt text cannot be edited, and a save may drop the image. Grimoire › Build a Spell is one such entry.

Steps to reproduce:

1. Sign in as a Keeper and open the help editor for Grimoire › Build a Spell.
2. Look at the Body field where the screenshot sits: it shows an empty block, with no image and no alt text.

_Acceptance criteria:_

- The Body editor shows an image block for each screenshot in a help entry's body, with its alt text editable
- Saving an entry with a screenshot, unchanged, leaves the body's image and alt text as they were
- A regression test opens an entry with a screenshot, edits its alt text, saves, and finds the new alt text in the stored body

**MB.309 — Production Is Backed Up by Neon Snapshots, Daily and Before Each Migration** · 4h

_Story:_ As a Keeper, I want production backed up by Neon snapshots every day and before each migration, so that lost or damaged data can be restored in one step without using up the branch limit.

Found on 2026-12-13. Production is on Neon's Launch plan. Before each production migration, `migrate.yml` makes a copy of the database as a child branch named `snapshot-<short sha>`, not as a Neon snapshot. Neon's snapshot is the feature built for backups. A child branch counts against the project's 10-branch limit, which is why `neon-snapshot-prune.yml` keeps only 3. Restoring a child branch takes the six manual steps in `claude-docs/db/snapshot-and-restore.md`. A snapshot restores into the existing branch in one call and keeps its connection string. Production also has no scheduled backup. Between migrations the only protection is Neon's history window, which is 1 day by default on Launch.

Steps to reproduce:

1. Open `.github/workflows/migrate.yml` at the step "Snapshot production before migrating".
2. Actual: the step calls Neon's branch-creation endpoint (`POST /branches`), and no step sets a backup schedule.
3. Expected: the step calls the snapshot endpoint (`POST /branches/{id}/snapshot`) with an expiry, and production's `main` branch has a daily backup schedule.

_Acceptance criteria:_

- A regression test under `tests/` reads `migrate.yml` and fails while the pre-migration step creates a branch instead of a snapshot
- `migrate.yml` creates a snapshot named `pre-migration-<short sha>` that expires after 30 days, and a rerun on the same commit keeps the existing snapshot
- `migrate.yml` sets a daily backup schedule on production's `main` branch, with each backup kept for 14 days, and setting it again changes nothing
- `neon-snapshot-prune.yml` deletes only the old `snapshot-*` branches
- `claude-docs/db/snapshot-and-restore.md` describes restoring a snapshot into `main` with `finalize_restore`
- The restore drill is run once and its result recorded: a manual snapshot of `main`, restored to a new branch that is checked and then deleted. Neon takes snapshots of root branches only, so `staging`, a branch of `main`, cannot hold the drill
- `claude-docs/ci/deploy.md`, "Neon snapshots", is corrected

**MB.310 — A Security Check Confirms It's You Before Setting a Password** · 4h

_Story:_ As a member with no password whose sign-in is over a day old, I want **Set Password** to ask me to confirm it's me on the same page, so that I never have to sign out and find my way back.

Found on 2026-12-14. Setting a first password needs a session younger than Better Auth's `freshAge`, a day. On an older session the Password section answers **Set Password** with a sentence telling the member to sign out and sign in again, and offers no way to do it. The owner asked for a security check in its place: a step that asks only for what a fresh sign-in needs, and does not feel like signing in again.

Steps to reproduce:

1. Sign in with a provider or a passkey to an account that has no password, and wait until the session is over a day old (or age its `created_at` in the database).
2. Open the account page's **Sign-In** tab and, under **Password**, choose a password and press **Set Password**.
3. Actual: the section shows "Adding a password needs a recent sign-in. Sign out and sign in again, then set your password." Nothing else is offered.
4. Expected: a **Confirm It's You** dialog opens on the same page, asks for one of the account's own ways in, and once passed the password is set.

_Acceptance criteria:_

- A regression test fails first: on a session over a day old, **Set Password** opens the check instead of the refusal sentence
- On a session younger than a day, **Set Password** sets the password with no check
- The **Confirm It's You** dialog lists only the ways into this account: its passkeys, its password, and its linked providers
- A wrong password is refused inside the dialog, and the dialog stays open
- A provider choice returns the member to the account page's **Sign-In** tab
- After a passed check, the password is set without a second press of **Set Password**
- The check is one shared piece that another section can open for its own action

**MB.311 — Every Change That Needs a Recent Sign-In Uses the Security Check** · 2.5h

_Story:_ As a member whose sign-in is over a day old, I want adding a passkey, removing a sign-in method and turning off two-factor to ask me to confirm it's me, so that none of them fails without saying why.

Found on 2026-12-14. Adding a passkey needs a session younger than Better Auth's `freshAge`, a day. On an older session **Add a Passkey** answers "No passkey was added. Try again, or add one from another device.", which does not say why. **Remove** on Sign-In Methods is hidden on such a session behind a **Sign In Again** button that signs the member out, and **Turn Off Two-Factor** answers with a sentence telling the member to sign out and back in. The owner chose MB.310's security check for all of them. This task builds on MB.310's shared check.

Steps to reproduce:

1. Sign in, and wait until the session is over a day old (or age its `created_at` in the database).
2. Open the account page's **Sign-In** tab and press **Add a Passkey**.
3. Actual: "No passkey was added. Try again, or add one from another device." The reason is not given.
4. Expected: the **Confirm It's You** check opens, and once passed the passkey prompt follows.

_Acceptance criteria:_

- A regression test fails first: on a session over a day old, **Add a Passkey** opens the check instead of the bare failure
- **Add a Passkey**, **Remove** on Sign-In Methods and **Turn Off Two-Factor** each open MB.310's check on a session over a day old, then carry on with the action once it is passed
- On a session younger than a day, none of the three opens the check
- The "Sign out and sign back in" sentences and the **Sign In Again** button are gone
- If the session ages past a day while the page is open, the server's refusal opens the check instead of a failure sentence

Owner decision (settled here, not in MB.310): when two-factor is on, a password passed in the check makes Better Auth end the old session before the code is verified, so closing the dialog at the code step leaves the member signed out. This task settles that case.
