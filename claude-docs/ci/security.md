# Security workflow

`.github/workflows/security.yml` runs a secret scanner and a static analyser. It is a workflow of its own, not a job of `pr-gate.yml`, so the gate's stand-down and path filters never skip it and a slow analysis never holds the gate up. It runs on a pull request into `main`, `staging`, `release/**` or `feature/**`, on a push to `main` or `staging`, and every Monday.

## Jobs

- **`secrets`** runs the gitleaks release binary, downloaded and checked against a SHA-256 written in the workflow. It is not `gitleaks/gitleaks-action`, which needs a paid licence key for an organisation-owned repository. A pull request is scanned over its own commits (`base..head`); a push and the weekly run scan the whole history. A finding fails the job, and the output is redacted so a real secret is not copied into the log. To raise the version, change `GITLEAKS_VERSION` and `GITLEAKS_SHA256` together, the checksum from the release's `checksums.txt` file.
- **`codeql`** runs CodeQL on the TypeScript and JavaScript without a build, and uploads the findings to code scanning, so they show under the repository's Security tab, "Code scanning". It needs `security-events: write`, so a pull request from a fork, whose token is read-only, cannot upload.

  On a pull request from this repository, the job also comments its results on the pull request. The analysis step's SARIF file (the standard JSON format for static-analysis results) lists every result in the repository, and an alert dismissed in GitHub is still in it, so the comment does not read it. Once the analysis has uploaded and GitHub has processed it, a step reads the open alerts for the pull request's merge ref (`code-scanning/alerts?ref=refs/pull/<n>/merge&state=open`) and the pull request's files with their patches (`pulls/<n>/files`). `.github/scripts/summarize-codeql.mjs` keeps the alerts that overlap a line the pull request added or changed, and turns them into a count, such as "2 alerts on the changed lines.", and a list of up to fifteen alerts, each with its file and line, rule, severity level, and message. A file GitHub gives no patch for (too large or binary) counts as changed throughout. The script also writes every kept alert to a text file that the comment's Output block shows. The comment goes through the shared action, `.github/actions/pr-comment` (claude-docs/ci/pr-comments.md), under the marker `codeql`: it passes with no alerts and fails with any, but a failing comment never fails the job. The job's permissions are `actions: read`, `contents: read`, `security-events: write` (upload, and reading the alerts) and `pull-requests: write` (the comment, and reading the pull request's files), and the `codeql` job alone holds the last. The three steps after the analysis carry `continue-on-error`, so a comment that cannot be written never fails the scan, and all three skip a pull request from a fork, whose token cannot write a comment.

Each job sets its own `permissions:`; the workflow's default is none. Every action is pinned to a full commit SHA with its version as a trailing comment.

## Allowing a false positive

A full-history scan found five matches, none a secret: a made-up token in a test, the alphabet a printed-card token is drawn from, two SHA-256 content hashes in `compendium/.converted-hashes.json`, a deleted file that the full-history scan still reads, and an Asana project id in a one-off script. Each is allowed by fingerprint (`commit:file:rule:line`) in `.gitleaksignore`, under a comment saying why. `.gitleaks.toml` holds no path allowlist: it only extends the scanner's default rules.

Add an entry only for a match that is not a secret. A real secret is revoked first and removed from history second; an allowlist entry never stands in for either.

## Reading and dismissing a code scanning alert

An alert is a finding CodeQL uploaded. Read the alerts for `staging`, where feature work merges first:

- On the repository's Security tab, under "Code scanning", set the branch filter to `staging`. The tab shows `main` by default, so an alert only on `staging` is hidden until the filter changes.
- Or with `gh api repos/<owner>/<repo>/code-scanning/alerts?ref=refs/heads/staging`. The token needs code scanning read permission.

An alert that is not fixed is dismissed, never left open, so a new one stands out. Each dismissal gives a reason, one of false positive, used in tests, or won't fix, and a one-line comment saying why. Dismiss it on the Security tab, or with `gh api -X PATCH repos/<owner>/<repo>/code-scanning/alerts/<n>`, sending `state=dismissed`, `dismissed_reason` and `dismissed_comment`. Dismissing needs code scanning write permission.

## Repository settings read when this was written

Read with read-only `gh api` calls on the `Aurora-Arctic/Sorrel-and-Salt` repository. The token the agent used has no administration scope, so the settings marked "owner read" were read by the owner on GitHub (Settings).

| Setting                                                                  | State                                                                                                                           |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Repository visibility                                                    | public                                                                                                                          |
| Rulesets on `main`, `staging`, `release/**`                              | three, each active                                                                                                              |
| `main` and `staging` rulesets                                            | block deletion and force pushes, require a pull request, 0 approvals                                                            |
| `release/**` ruleset                                                     | blocks deletion and force pushes only                                                                                           |
| Required status checks in any ruleset                                    | none: no check is required to merge                                                                                             |
| Ruleset bypass                                                           | one user, always                                                                                                                |
| Secret Protection (secret scanning) and push protection                  | on, both (owner turned them on)                                                                                                 |
| Classic branch protection on `main` and `staging`                        | none (owner read); further rules wait on M7.A.1, the merge queue                                                                |
| Actions permissions (allowed actions, default workflow token permission) | not found: the owner did not see these on the repository Settings page                                                          |
| Fork pull request settings                                               | secrets are never sent to a fork PR run on a public repository; the approval setting was not found with the Actions permissions |
| Code scanning default setup                                              | off (owner read); `security.yml` is the advanced setup                                                                          |

Code scanning's default setup and an advanced workflow cannot both run: if default setup is on, the `codeql` job's upload fails and the owner turns default setup off.
