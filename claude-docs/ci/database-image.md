## Database image

- **`POSTGRES_PASSWORD` must never be a Dockerfile `ARG` or `ENV`** — GitHub's
  `SecretsUsedInArgOrEnv` build check flags it. Generate it with `export` inside
  the `RUN` step instead. `POSTGRES_HOST_AUTH_METHOD=trust` was considered as
  the fix and **rejected**: it bakes passwordless auth into the shipped
  `pg_hba.conf`.
- **`Docker/Dockerfile.postgres`** — the official `postgres` image with `pg_trgm` and
  `unaccent` (the two extensions §5 names) and an empty `sorrel_template` database baked in at
  _build_ time, by running the official image's own `docker-entrypoint.sh`
  inside a `RUN` step instead of leaving it to first boot. No schema or seed
  data is baked in, and none will be: M1.27 was specified to extend this
  image with the migrated, seeded template and instead builds that template
  at test-run setup (`tests/support/seeded-database.ts`;
  [`ci.md`, "The seeded test template is built at test-run setup, not baked into the Postgres image"](../design-decisions/ci.md#the-seeded-test-template-is-built-at-test-run-setup-not-baked-into-the-postgres-image)),
  so the image's contents depend on nothing under `src/`. Its `CMD` starts
  the server with `max_connections=200`: the one setting every
  consumer of the image reads, since compose passes no `command:` and a CI
  `services:` entry cannot, and it is the budget a test run is held under
  ([`testing/db-harness.md`](../testing/db-harness.md#connections-per-run-mb179)).
  Changing it changes the image's hash, so the PR rebuilds it.
- **The test role may end an autovacuum worker**. The test harness
  drops and re-clones its databases with `DROP DATABASE ... WITH (FORCE)`,
  which ends every session still connected first. One of them can be
  Postgres's autovacuum worker, the background process that analyses a
  freshly seeded database a minute or so after the seed. That worker runs as
  no role, and Postgres lets only a superuser or a member of the built-in
  `pg_signal_backend` role end it, so the init script grants `sorrel` that
  membership. Without it a drop that lands while the worker is busy fails
  with `permission denied to terminate process`, as PR #808's Playwright
  teardown did after every test had passed. The grant cannot end a
  superuser's session, and this image is CI's and the devcontainer's only,
  never Neon's.

  **An existing devcontainer database volume keeps its old roles.** The
  grant is written into the image's data directory at build time, and a
  `postgres_data` volume made from an earlier image keeps the roles it was
  made with, so a rebuilt image alone does not bring it. A developer whose
  local runs fail the same way either recreates the volume with
  `make docker-rebuild` (`down -v`, which also empties the other named
  volumes), or keeps it and runs the grant once from the host, as the
  `postgres` superuser the container's local socket admits without a
  password:
  `docker compose -f Docker/docker-compose.yaml exec postgres psql -U postgres -c 'GRANT pg_signal_backend TO sorrel'`.

- **`build-db-image.yml`** — builds and publishes it to GHCR through the
  `build-image` action ([Composite actions](composite-actions.md)), tagged with
  a `hashFiles()` hash of `Docker/Dockerfile.postgres` /
  `Docker/postgres-init/**`. No `latest` tag — nothing in the repo ever
  read it: `docker-compose.yaml` builds the Dockerfile locally rather than
  pulling any tag, and every CI caller pins the hash tag. Its triggers are
  `workflow_call`, from `pr-gate.yml` (below), and `workflow_dispatch`. The
  action's `Check if image already exists` step skips the build whenever the
  hash tag is already published, so buildx runs only on a genuine miss.
  `src/db/**` sat in the hash from M0.18 to M1.27, against the day the schema
  would be baked in — and since it was never in the build context
  (`Dockerfile.postgres` only `COPY`s `Docker/postgres-init`'s SQL), every
  migration republished byte-identical layers under a new tag. M1.27 removed it:
  the template is populated at test-run setup, so a migration no longer touches
  this workflow at all, and the image rebuilds only when the Dockerfile or its
  init script changes.

  **No `push` trigger**. The layer cache is in the registry, one copy
  every build writes and every branch reads ([Composite
  actions](composite-actions.md)), so a push has no branch-scoped cache to
  seed; and a PR that changes the image builds it through `pr-gate.yml`
  first, so a push would find the tag already published. MB.17 and MB.99 have
  the trigger's history and the timings.

- **`build-db-image.yml`'s `workflow_call` trigger** runs whenever
  it is called, whatever the calling PR touched, and exposes an `image`
  output. The caller is
  `pr-gate.yml`'s own top-level `build-db-image` job —
  built once there and passed down as a `db-image` input to both
  `vitest.yml` and `playwright.yml`, each keying their own
  `services: postgres:` block off it. **Not** `vitest.yml`/`playwright.yml`
  calling `build-db-image.yml` themselves: that was the original M1.14 shape
  and it meant two independent nested `workflow_call`s (each its own
  checkout/docker-login/buildx-setup) for an image the content-addressed tag
  makes identical either way — caught and fixed after the first real
  `pr-gate.yml` run. The `verify-db-image` job that used to prove this
  pattern out standalone (job-level `services:` + `docker exec ... psql -c
'SELECT 1'`, since the image's `host`/TCP auth rules need a password
  generated and discarded at build time while the `local`/Unix-socket rule
  stays `trust`) is gone — `vitest`/`playwright` are the real M1 consumer it
  was scaffolding for, connecting over TCP as the `sorrel` role instead (a
  real, non-discarded password — see
  `Docker/postgres-init/enable-extensions.sql`).

### Testing the entrypoint

To test docker-entrypoint.sh at image-build time, neuter its final `exec "$@"` line with sed so the init returns, then assert the line was restored
