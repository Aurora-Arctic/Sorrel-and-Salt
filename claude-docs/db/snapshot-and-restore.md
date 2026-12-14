## Backups before and between production migrations, and the restore runbook

Expand/contract keeps a bad _release_ recoverable by rolling the app back. It says
nothing about a migration that runs cleanly but corrupts or loses data outright (a
backfill with a wrong predicate, an errant `UPDATE`): an app rollback then just
points working code at a damaged database. A backup exists for that failure
mode, and for any other loss of data.

A Neon snapshot is a saved copy of a root branch's data at one moment. It is not a
branch: it takes no connection string and counts nothing against the project's
branch limit. Restoring one writes its data back into a branch in a single call,
and that branch keeps its connection string. Neon takes snapshots of root branches
only, so `main` can be snapshotted and `staging`, a child of `main`, cannot.
**What happens automatically.** `migrate.yml` takes one snapshot on a production
**What happens automatically.** `migrate.yml` does one thing on a production
deploy. Preview (`staging`, hotfix) migrations do not; those databases are
already disposable
([`data.md`, "Neon branch strategy: persistent staging vs. ephemeral hotfix branches"](../design-decisions/data.md#neon-branch-strategy-persistent-staging-vs-ephemeral-hotfix-branches)).

- **Before it applies pending migrations**, it snapshots `main` as
  `pre-migration-<short sha>`, the seven-character short SHA of the commit whose
  migrations are about to run. The snapshot expires after 30 days. A rerun on the
  same commit finds the snapshot by name and keeps it, because it holds the
  database from before the first attempt migrated it.
- **The daily schedule** is set once by the operator, not by CI: one backup a day at
  03:00 UTC, each kept 14 days. Neon names these backups itself.

The snapshot step is guarded on `NEON_API_KEY`/`NEON_PROJECT_ID` the same way `deploy.yml`
guards on the Vercel secrets (`claude-docs/secrets.md`). While those two rows are
unset the step warns and skips rather than failing the job. Scheduled backups need a
paid Neon plan; production is on Launch.

`migrate.yml` used to branch `main` as `snapshot-<short sha>` instead. Nothing makes
those branches now. `neon-snapshot-prune.yml` runs weekly and deletes every
`snapshot-*` branch it finds, and no branch with another name.

**The Neon calls**, all under `https://console.neon.tech/api/v2/projects/{project_id}`:

| Purpose                 | Call                                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------- |
| Make a snapshot         | `POST /branches/{branch_id}/snapshot?name=…&expires_at=…`                                    |
| List snapshots          | `GET /snapshots`                                                                             |
| Read or set the backups | `GET` or `PUT /branches/{branch_id}/backup_schedule`                                         |
| Restore a snapshot      | `POST /snapshots/{snapshot_id}/restore`, body `name`, `target_branch_id`, `finalize_restore` |

Neon's documentation does not say a snapshot name is unique, so the workflow looks a
name up before it creates one and never relies on a refusal.

## Restoring a snapshot into `main`

A restore is a production-incident call, made by a human operator holding a Neon API
key, never automatic and never made by CI.

1. Find the snapshot. For a bad migration, it is `pre-migration-<short sha>` of the
   commit that ran it; for anything else, the newest daily backup from before the
   damage. List them with `GET /snapshots` or in the Neon console.
2. Restore it into a **new branch first**, and check the data there. Leaving
   `finalize_restore` false keeps `main` untouched while you look.
3. Snapshot `main` as it is now, for example `pre-restore-<date>`, so the restore
   itself can be undone.
4. Restore it into `main`: call the restore endpoint with `target_branch_id` set to
   `main`'s id and `finalize_restore` set to `true`. Neon moves `main`'s compute to
   the restored data. `main` keeps its connection string, so `DATABASE_URL` in
   Vercel does not change and nothing is redeployed.
5. Check the app against production, then run the migrations that were rolled back
   only once the cause is fixed.

**The data-loss window is real and unavoidable**: every write `main` accepted
between the snapshot's creation and the moment the restore is finalised is gone.
For a pre-migration snapshot the window is normally seconds to a few minutes after
the migration starts; for a daily backup it is up to a day.

## Restore drill

The drill proves the runbook against real Neon before a real incident. It runs on
`main`, because Neon snapshots root branches only and `staging` cannot hold it. It
restores to a **new branch** and never finalises into `main`, so production is not
touched. The operator needs the production Neon key, which is why the owner runs it
and no agent does.

Placeholders: `$NEON_API_KEY`, `$PROJECT_ID`, and `$MAIN_ID` (the `id` of the branch
named `main`, from `GET /branches`).

1. Take a manual snapshot of `main`:

   ```sh
   curl -sS --fail-with-body -X POST \
     "https://console.neon.tech/api/v2/projects/$PROJECT_ID/branches/$MAIN_ID/snapshot?name=restore-drill&expires_at=$(date -u -d '+1 day' +%Y-%m-%dT%H:%M:%SZ)" \
     -H "Authorization: Bearer $NEON_API_KEY"
   ```

   Note `snapshot.id` from the response as `$SNAPSHOT_ID`.

2. Restore it to a new branch, with `finalize_restore` left false:

   ```sh
   curl -sS --fail-with-body -X POST \
     "https://console.neon.tech/api/v2/projects/$PROJECT_ID/snapshots/$SNAPSHOT_ID/restore" \
     -H "Authorization: Bearer $NEON_API_KEY" -H "Content-Type: application/json" \
     -d '{"name": "restore-drill-check"}'
   ```

   Note `branch.id` as `$DRILL_BRANCH_ID` and the endpoint's `read_write_host`.

3. Check the new branch. Connect with its host and read-only checks, such as a row
   count of `users` and `spells` against `main`, and the latest `__drizzle_migrations`
   row matching.

4. Delete the check branch and the snapshot:

   ```sh
   curl -sS --fail-with-body -X DELETE \
     "https://console.neon.tech/api/v2/projects/$PROJECT_ID/branches/$DRILL_BRANCH_ID" \
     -H "Authorization: Bearer $NEON_API_KEY"
   curl -sS --fail-with-body -X DELETE \
     "https://console.neon.tech/api/v2/projects/$PROJECT_ID/snapshots/$SNAPSHOT_ID" \
     -H "Authorization: Bearer $NEON_API_KEY"
   ```

5. Record the result below: date, who ran it, and anything that did not match the
   written steps.

_Not yet drilled as of this record._
