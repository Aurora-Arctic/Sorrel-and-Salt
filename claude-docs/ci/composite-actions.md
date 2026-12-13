## Composite actions

`.github/actions/` — six actions, adding `vercel-secrets-guard`. `duration` is an **optional** input on
`job-summary` and `pr-comment`, so restoring the timer actions MB.32 deleted
would need no edit at any call site; nothing passes it today.

- **`checkout-to-app`** — `actions/checkout`, then
  `cp -a "$GITHUB_WORKSPACE"/. /app/`. Every other local action resolves as
  `./.github/actions/<name>` once checked out; this one runs _before_ that
  checkout exists, so **callers must reference it by full
  `Aurora-Arctic/Sorrel-and-Salt/...@<commit id>` path**, a full 40-character commit id on `main`, like every remote action. A change to `checkout-to-app/action.yml` takes effect only once the 16 refs are moved to a commit that holds it.
  - **Copy-only is sufficient because the image carries no source**.
    `cp -a` overlays and never deletes, which is safe only when there is
    nothing underneath for a stale file to survive _as_: `Dockerfile.node`
    copies in the two manifests, runs `npm ci`, and stops, so `node_modules` is
    all the image contributes to `/app` and the checkout is the only source a
    job ever sees; `Dockerfile.e2e` is the same. How a baked-in `COPY . .`
    once left every deleted file on disk in every job, and why removing the
    layer beat cleaning up after it, is MB.42's and
    [`ci.md`, "The CI images carry no source layer"](../design-decisions/ci.md#the-ci-images-carry-no-source-layer).
  - **Review is what keeps it that way.** Each Dockerfile copies an allowlist
    — the two manifests, plus `Docker/playwright-entrypoint.sh` for
    `Dockerfile.e2e`'s `headed` stage — and `COPY src src` is as much a
    source layer as `COPY . .`, so a new COPY is a decision, not a
    convenience. MB.224 retired the guard that parsed them: a test of the
    Dockerfile proves no behaviour a user depends on.
    A Dockerfile change also runs on its own PR, because `pr-gate.yml` builds
    the image under a tag hashed from `Dockerfile.node` and
    `package-lock.json`; an edit to this action does not, because every caller
    resolves it at `@main`.
- **`run-check`** — the steps every `checks.yml` job but `audit` shares: the command
  under `set -o pipefail` teeing to `/app/output.log`, the summarising script,
  then `job-summary` and `pr-comment`.
- **`vitest-part`** — the steps each of `vitest.yml`'s three part jobs shares: the
  Vitest run for the part's projects with coverage as a blob and the thresholds
  off, the blob upload, the summarising script and the part's section of the
  comment. Its inputs are `name`, `projects`, `pr-number` and `merge-queue`. Each
  job keeps its `container:`, `services:` and `env:`, which a composite action
  cannot hold.
- **`job-summary`** — a pass/fail `$GITHUB_STEP_SUMMARY` callout, with a tailed
  log excerpt on failure.
- **`pr-comment`** — upserts one marked comment per check (`<!-- ci-<slug> -->`)
  through `.github/scripts/lib/pr-comment.cjs`, the renderer every CI comment
  shares. A single-result comment uses `minimize` (resolve-on-pass) or
  `comment` (always post) mode, plus a separate fail-only thread for
  `merge-queue: true` callers. With `section` it writes one section of the
  shared Vitest or Playwright comment, and with `reset` it starts one
  ([`pr-comments.md`](pr-comments.md)). Every caller runs
  it under `!cancelled()`, not `always()`: the action reads any outcome but
  `success` as a failure, so a leg cancelled by a newer push's
  `cancel-in-progress` posted "❌ failed — 0 errors" over a check that never
  finished. The next run's comment is the one that counts.
- **`build-image`** — the build-or-reuse sequence `build-image.yml`,
  `build-e2e-image.yml` and `build-db-image.yml` share: compute the
  content-addressed GHCR tag, log in, set up buildx, `docker buildx imagetools inspect`
  the tag, and `docker/build-push-action` only on a miss; the `image`
  output is the ref. Three things stay in the caller because the action cannot
  take them: `actions/checkout` (a local action resolves from the checked-out
  tree), the `hashFiles(...)` call (it takes literal globs, so the hashed list
  is written where it can be read; the action fails on an empty hash rather
  than pushing an untagged ref), and `secrets.GITHUB_TOKEN` (`secrets` is out
  of scope inside a composite, so the registry password is an input — the same
  route `vercel-secrets-guard` takes).
  - **The layer cache is in the registry**. buildx reads and writes
    `ghcr.io/<repo>/<path>:buildcache` with `mode=max`, one tag per image
    beside its hash tags, so a build on one PR warms the next PR's and every
    branch reads the same copy. `mode=max` caches the stages before the
    target too, which is how `testing` reuses `development`'s `npm ci`
    layer. The e2e image never shares that layer: `Docker/Dockerfile.e2e` is
    a separate file on a Debian base, and its `e2e` target is that file's
    first stage, so the cache holds only the e2e image's own layers, its
    `npm ci` among them. A hash tag is hex, so it can never collide with
    `buildcache`.
  - **Why not the Actions cache.** A `type=gha` entry written by a
    `pull_request` run can be restored only by re-runs of that PR, so each
    PR stored its own copy of the same blobs, filled the 10 GB cap, and got
    the Next.js and npm caches, the entries that do pay, evicted by last
    access. Exporting there also rewrote layers the push had just uploaded,
    where a registry export finds those blobs and writes a manifest. The
    measurements are
    [`ci.md`, "The CI Vitest job: DOM only where needed, GitHub's runner"](../design-decisions/ci.md#the-ci-vitest-job-dom-only-where-needed-githubs-runner),
    "Facts the plan rests on".
  - **Cost.** GHCR storage is free for a public repo. Each build moves
    `:buildcache` and leaves the previous cache manifest untagged, the same
    way the hash tags already accumulate; pruning the packages' old versions
    is a later task.
- **`vercel-secrets-guard`** — the warn-and-skip check on
  `VERCEL_DEPLOY_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID`, at `id: guard`
  in `migrate.yml`'s `migrate` job and `deploy.yml`'s `deploy` and `teardown`
  jobs; `skipping` is the word the warning names. Every later step in those
  jobs is gated on `steps.guard.outputs.enabled == 'true'`, which is why the id
  is fixed. The three secrets arrive as inputs, and a reference to a secret
  that does not exist is `''`, so a misspelt name still reads as unset. The
  Neon guards — `migrate.yml`'s `neon-guard` and `neon-snapshot-prune.yml`'s
  `guard` — stay inline: a different, two-secret shape, and the prune workflow
  has no checkout to resolve a local action from.

**What cannot become a composite action**, so it is not re-proposed: the
`container:` / `defaults:` preamble every `checks.yml` job,
`vitest.yml` and `playwright.yml` share, and the `services: postgres:` block `vitest.yml` and
`playwright.yml` share. Those are job-level keys, evaluated before the first
step runs; a composite contributes steps and nothing above them, and the only
job-level `uses:` is a reusable workflow, which is a whole job rather than a
piece spliced into one. That repetition is the price of the shape and stays
where [Container jobs](reusable-checks.md) describes it.

### Image build

mb.96: a manifest-last tag push makes cancelled builds harmless
