# CI pipeline

`.github/` holds the workflows and the composite actions they share. Nothing under `.github/workflows/` hardcodes a repository name except the callers of `checkout-to-app`; everything else derives from `github.repository`. **Every remote action is pinned to a full commit id**, with its release as a trailing comment (`uses: actions/checkout@<commit id> # v7.0.1`). A tag or branch can be moved by its owner, and a job holding deploy secrets would then run whatever it points to. `tests/guards/workflow-action-pins.test.ts` fails on any other form, with no allowlist. A local `./` path is already fixed to the checkout's own commit.

**Packages come from the lockfile, and are checked.** The Vercel CLI is a dev dependency, run as `npx --no vercel`, so no job installs it globally. The `audit` job in `checks.yml` runs `npm audit signatures` after its report and fails the job on a bad registry signature; `npm audit` itself reports and never fails.

**The overrides under `vercel` in `package.json` lift the Vercel CLI's own dependencies to patched releases, within the major version each one already asks for.** The overrides stay under `vercel` alone: an override named for a package nested inside it (`@vercel/cli-support`) replaces the rules it inherits, so its own packages lose their patched versions. A new override pins a package in the lock only after its old nested copy is deleted from `package-lock.json`, because npm leaves a copy that already exists. The top-level `get-tsconfig` override stops `npm ls` flagging the one copy that the Vercel CLI and the repo's own tools share. The CLI is a dev dependency, used only by the deploy and migrate workflows, so each advisory below has no path outside the deploy CLI. These stay open, because the fix is a new major version of a package the CLI pins to an older one, and forcing that into the CLI could break a deploy:

- `tar` (7.x, patched only in 8.x), reached through `@mapbox/node-pre-gyp`, `@vercel/container` and `@vercel/fun`.
- `undici` (5.x, patched in 6.x and later), reached through `@vercel/node` and `@vercel/cli-support`.
- `@fastify/busboy` (2.x, patched in 3.x), reached through those two `undici` copies.

The roll-up advisories on `vercel` and its `@vercel/*` builders are these three. `npm audit` offers `vercel@65.2.0` as the fix, which is older than the version in use. The advisories clear when a Vercel CLI release moves those three, so re-check after each CLI update.

A citation in code names the file below, not this page.

## Files

- `composite-actions.md`: the six composite actions in `.github/actions/`.
- `reusable-checks.md`: the `workflow_call` workflows (`checks.yml`, vitest, playwright, gitflow) and the `merge-queue` input.
- `aggregating-workflows.md`: the workflows that run the reusable ones, such as `pr-gate.yml`.
- `security.md`: the secret scanner and CodeQL, how a false positive is allowed, how a code scanning alert is read and dismissed, and the repository settings read.
- `pr-comments.md`: the one layout every CI comment uses, the shared Vitest and Playwright comments, and how concurrent jobs write them.
- `deploy.md`: the CI-only Vercel deploy and the production migration step.
- `database-image.md`: the Postgres image CI builds and why its password is never a build argument.
- `runner-budget.md`: the runner choice and the minutes each job spends.
- `running-ci-locally.md`: running the reusable checks through `act`.

### Changing GitHub settings

Confirm live GitHub settings (rulesets, branch protection) with the owner before changing them, and report a write blocked by permissions as a manual follow-up
