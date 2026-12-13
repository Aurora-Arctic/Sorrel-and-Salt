---
paths:
  - 'claude-docs/TASKS.md'
  - 'claude-docs/tasks/**'
  - 'claude-docs/waves/**'
  - 'claude-docs/task-tracking.md'
  - 'scripts/task-board.mjs'
  - 'scripts/tasks-md.mjs'
  - '.claude/skills/**'
  - '.github/workflows/close-task-on-merge.yml'
---

# Task-tracking rules

The long form of `CLAUDE.md`'s GitHub task tracking section. claude-docs/task-tracking.md is the board's shape and the mechanics these rules rest on, and claude-docs/design-decisions/process.md, "Task tracking on GitHub Issues and Projects" why the board moved from Asana. Nothing is written to Asana again: the workspace stays, archived, only so older PR bodies' permalinks resolve.

The issues and `TASKS.md` are expected to agree. A task minted as an issue gets its entry in `claude-docs/tasks/<milestone>.md` in the same pass, or the docs silently fall behind; and **an entry edited afterwards is synced to its issue in the same pass**, `node scripts/task-board.mjs sync <ID> …`, which brings the title, body and `Estimate` to the entry (claude-docs/task-tracking.md, "Sync").

A closed task's entry is its heading line only; its body is in `claude-docs/archive/tasks-closed-waves.tar.gz`. Never run `task-board.mjs sync` on a closed id: it would blank the issue body.

## Everything goes through `gh`

Issues, milestones, sub-issues, issue types, dependencies and Projects are on GitHub's free plan, and `gh` in the devcontainer carries `--parent`, `--type`, `--add-blocked-by` and the `project` commands. A skill's board calls are `scripts/task-board.mjs`'s commands (claude-docs/task-tracking.md, "scripts/task-board.mjs"); the repo, the Project and its `Status` and `Estimate` fields are tabled under "The board" there.

## Board layout

The objects (repo, Projects, fields, milestones, issue types, labels, sub-issues) are tabled in claude-docs/task-tracking.md, "The board". The rules for keeping them:

- **Each task is on exactly one Project, its milestone's.** `scripts/task-projects.mjs` names the Projects, their id prefixes and their milestone prefixes, and no other file writes a Project number. Sorrel & Salt (Project 1) takes `M…`, `MB.…` and `MW.…` ids and unprefixed milestones; Sorrel & Salt V1.Next (Project 4) takes `N<wave>.<n>`, `ND.<n>`, `NO.<n>` and `NB.<n>` ids and milestones starting `N · `. A task changes Project only by `milestone <ID> "<title>"`, which moves it (claude-docs/task-tracking.md, "Projects").
- **One issue per task, titled `<Task ID> — <title>`**, exactly as its entry in `claude-docs/tasks/` heads it. The id is the first thing in the title and nothing precedes it: no marker, no emoji. Status is a field, not a prefix, so a status change never rewrites a title.
- **A wave's milestone description is its id list, then a link.** The first line holds the wave's task ids in execution order; a blank line follows; then the link to its wave file on `staging`, `https://github.com/Aurora-Arctic/Sorrel-and-Salt/blob/staging/claude-docs/waves/<slug>/wave-<NN>.md`. The ordering reasoning lives in that file alone. A task added to a wave is added to the first line in the same pass, and `reorder` reports a first line that differs from the wave's row. The wave number is two digits because GitHub sorts milestones alphabetically.
- **Every issue has a milestone**; a retired task sits in the closed `Retired — not done` one.
- **A bug is a failure that reached `staging` or production, never one found in an open PR; new work, a refactor, a doc or a sweep is a `Task` whatever its id.** The id prefix decides nothing: an `MB.*` id is new work as often as a fix. The `hotfix` label marks a bug that ships straight to `main`, and the label, not the type, decides the branch skill; `start-task` asks when the issue is ambiguous.
- **Every tracked issue carries the `tracked` label**, and a Project 4 issue carries `v1-next` as well. Project 1's auto-add filter is `is:issue label:tracked -label:v1-next`, so a Project 4 issue never lands on Project 1. A public repo lets anyone open an issue, so an issue without the label is a visitor's until someone triages it onto the board.
- **The board is kept in execution order**, each Project by its own wave table in `TASKS.md`, read wave by wave: `node scripts/task-board.mjs reorder` prints the moves that restore it and `--apply` makes them; a task on a milestone with no wave row is placed with `move <ID> --after <ID>` or `move <ID> --last`, and moved to another milestone with `milestone <ID> "<title>"` (claude-docs/task-tracking.md, "Order").
- **A retired task is closed as `not planned`**, its title reading `<ID> — [RETIRED] <title>`; a done task is closed as `completed`. `node scripts/task-board.mjs retire <ID>` closes it and moves it to that milestone; the `[RETIRED]` heading is a hand edit, synced before `retire` runs.

## Status

A task's status is its issue's own GitHub status, and both Projects sync their `Status` field from it.

| Status        | Set it when                                                                                                                                                                                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Backlog`     | Never set by hand: GitHub sets it when the issue is created. An open issue with no status counts as `Backlog`, and `find` prints it so.                                                                                                                                                           |
| `In progress` | The feature branch for the task exists and work has started — not when the task is merely read or planned.                                                                                                                                                                                        |
| `In review`   | The PR is open. GitHub sets it when a ready PR that closes the issue opens; set it by hand as well in the same turn the PR is created, alongside the comment carrying the PR link, since a PR into `staging` is not linked by GitHub. A stack sets it once, with one comment listing every layer. |
| `Done`        | The PR is **merged** — by mechanism, never by hand, and a green CI run is not a merge. The issue's closing on merge sets it (claude-docs/task-tracking.md, "Status").                                                                                                                             |

`node scripts/task-board.mjs status <ID> "<Status>"` sets it: a status left stale says work is happening that is not. It never skips a state — a task that goes `Backlog` → `Done` hides the review step — and a closed issue outranks its status. A PR closed without merging moves its task back to `In progress` by itself. GitHub sets the first state and the closing sets the last, so never `gh project item-add` a task and never set `Backlog`; the script refuses the old name `Not Started` (claude-docs/task-tracking.md, "Status").

## Finding a task by its id

`node scripts/task-board.mjs find M2.6` is the lookup: it keeps the tracked issue whose title starts with `M2.6 — `, and the space-padded dash is what makes the match exact (claude-docs/task-tracking.md, "The title rule"). Never look a task up with `gh issue list`, whose GraphQL query trips the secondary rate limit, or a `--search` query, which tokenises on punctuation. Zero matches, or more than one: stop and say so, never guess.

## PR bodies and comments

- **A PR body opens with a single `Closes #N` line**, then a blank line — or `Refs #N` for a PR that does not finish the task. That line is what the Action reads on merge, and on a PR into `staging` it only closes the task on merge: a PR into `staging` is listed under the issue's Development section by `node scripts/task-board.mjs link-pr <ID> <PR number>`, which `/create-pr` runs after it creates or updates the PR.
- **A stack of layered PRs for one task puts `Closes #N` on the top layer only and `Refs #N` on every layer below it**, so the task closes when the last layer merges and a lower layer merged alone leaves it open. Each layer's title opens `<ID> — `. `link-pr` runs for the top layer only, and one closed layer is not a closed task (`.claude/skills/create-pr/reference-stack.md`).
- **`node scripts/task-board.mjs comment <ID> "<text>"` posts, under `CLAUDE.md`'s names-never-values line**, because the repo is public and a comment is indexed before anyone reads it; the script refuses text that looks like a value (claude-docs/task-tracking.md, "Comments"). Comment as work proceeds; the status field summarises the comments, not replaces them.

## Minting a task

Re-check the next free id right before minting — another session may have taken it — then:

```sh
gh issue create --title "<ID> — <title>" --type Task --label tracked --milestone "Wave 07 — GraphQL" --body-file <notes>
node scripts/task-board.mjs estimate <ID> 3
node scripts/task-board.mjs reorder --apply
```

A Project 4 task also takes its Project's `label` from `scripts/task-projects.mjs` (`--label tracked --label v1-next`) and an `N · ` milestone, and, since Project 4 has no auto-add, `node scripts/task-board.mjs place <ID> --apply` runs before `estimate`.

The notes are the entry's text in `claude-docs/tasks/<slug>/<milestone>.md`, in the directory of the task's Project. The entry, the wave's row in its Project's execution-order table in `TASKS.md`, its wave file in `claude-docs/waves/<slug>/` where the reasoning changes, `tasks/v1/mb.md`'s summary table for a Project 1 bug and the first line of the milestone's description are edited in the same pass, the row before `reorder --apply` runs, since that places the new item by the row. An issue minted into a closed milestone takes it after creation (claude-docs/task-tracking.md, "Minting a task").

## Estimating an audit's findings

Before an audit gives hours for its findings, it finds two or three Done tasks of the same kind and size, and scales its estimates to them. For removing duplicated code, those are MB.206 → MB.226.
