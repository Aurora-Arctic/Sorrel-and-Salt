# Security workflow

`.github/workflows/security.yml` runs a secret scanner and a static analyser. It is a workflow of its own, not a job of `pr-gate.yml`, so the gate's stand-down and path filters never skip it and a slow analysis never holds the gate up. It runs on a pull request into `main`, `staging`, `release/**` or `feature/**`, on a push to `main` or `staging`, and every Monday.

## Jobs

- **`secrets`** runs the gitleaks release binary, downloaded and checked against a SHA-256 written in the workflow. It is not `gitleaks/gitleaks-action`, which needs a paid licence key for an organisation-owned repository. A pull request is scanned over its own commits (`base..head`); a push and the weekly run scan the whole history. A finding fails the job, and the output is redacted so a real secret is not copied into the log. To raise the version, change `GITLEAKS_VERSION` and `GITLEAKS_SHA256` together, the checksum from the release's `checksums.txt` file.
- **`codeql`** runs CodeQL on the TypeScript and JavaScript without a build, and uploads the findings to code scanning, so they show under the repository's Security tab, "Code scanning". It needs `security-events: write`, so a pull request from a fork, whose token is read-only, cannot upload.

Each job sets its own `permissions:`; the workflow's default is none. Every action is pinned to a full commit SHA with its version as a trailing comment.

## Allowing a false positive

A full-history scan found five matches, none a secret: a made-up token in a test, the alphabet a printed-card token is drawn from, two SHA-256 content hashes in `compendium/.converted-hashes.json`, and an Asana project id in a one-off script. They are allowed in two places, each with a comment saying why:

- `.gitleaks.toml` allows a whole path. It holds the hashes file, because a new compendium entry adds a line like the two found.
- `.gitleaksignore` allows one finding by its fingerprint (`commit:file:rule:line`).

Add an entry only for a match that is not a secret. A real secret is revoked first and removed from history second; an allowlist entry never stands in for either.

## Repository settings read when this was written

Read with read-only `gh api` calls on the `Aurora-Arctic/Sorrel-and-Salt` repository. The token the agent used has no administration scope, so most settings could not be read; those are named, and the owner reads them on GitHub (Settings).

| Setting                                                                                      | State                                                                                      |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Repository visibility                                                                        | public                                                                                     |
| Rulesets on `main`, `staging`, `release/**`                                                  | three, each active                                                                         |
| `main` and `staging` rulesets                                                                | block deletion and force pushes, require a pull request, 0 approvals                       |
| `release/**` ruleset                                                                         | blocks deletion and force pushes only                                                      |
| Required status checks in any ruleset                                                        | none: no check is required to merge                                                        |
| Ruleset bypass                                                                               | one user, always                                                                           |
| Secret scanning and push protection (`security_and_analysis`)                                | not readable: the API returns nothing without an administration scope                      |
| Classic branch protection on `main` and `staging`                                            | not readable: HTTP 403 (a ruleset may be all there is)                                     |
| Actions permissions (allowed actions, default workflow token permission)                     | not readable: HTTP 403                                                                     |
| Fork pull request settings (approval for outside contributors, secrets sent to fork PR runs) | not readable: HTTP 403; the private-repo endpoint is also 403                              |
| Code scanning default setup                                                                  | not readable: HTTP 403; `security.yml` is the advanced setup, so default setup must be off |

Code scanning's default setup and an advanced workflow cannot both run: if default setup is on, the `codeql` job's upload fails and the owner turns default setup off.
