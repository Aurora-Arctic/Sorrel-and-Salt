# Review process log and evaluation

This is the log of the review process that merged on 2026-11-18, and the evaluation written from it. The process is stacked pull requests (a task split into small layers, each a pull request into the layer below), a gate that runs in full only on the top layer, a tests-first layer, Plannotator reviews, difftastic, and the Graphify code graph. The process is described in [`review-workflow.md`](review-workflow.md).

The log has one row for every pull request merged from 2026-11-19 to 2026-12-12: 132 rows. No log was kept while the work happened, so every row was rebuilt afterwards from two sources:

- **GitHub.** The merged pull request list, and the runs and jobs of the `PR Gate` workflow (`pr-gate.yml`).
- **Saved session transcripts.** The records of the agent sessions that did the work, read for tool calls and review verdicts. No transcript text is stored here, only counts and yes or no answers.

## How each column was filled

Each column is marked as counted (read directly from a record), heuristic (a named rule that can be wrong), estimated, or inferred (a conclusion drawn from other records).

| Column                                  | Source and rule                                                                                                                                                                                                                                  | Kind      |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| Date                                    | The day the pull request was merged.                                                                                                                                                                                                             | Counted   |
| Pull request, Task                      | The pull request number, and the task id before " — " in its title. Dependabot version bumps show `Dependabot`; one pull request with no task id shows `—`.                                                                                      | Counted   |
| Lines changed                           | Lines added plus lines deleted.                                                                                                                                                                                                                  | Counted   |
| Minutes to review                       | The gap between a review being submitted in Plannotator and its verdict, summed per pull request. Gaps over 24 hours are dropped. It includes time the owner was away. A stack's layers share one review, so each layer carries the same figure. | Estimated |
| Gate failed for a real problem          | A failed gate run, followed by a new commit on the branch whose gate run passed.                                                                                                                                                                 | Heuristic |
| Gate failed wrongly                     | A failed gate run whose same commit later passed with no code change. None was found.                                                                                                                                                            | Heuristic |
| Tests-first review changed the criteria | Only for a pull request that is a tests-first layer. `yes` if a Plannotator verdict with notes, or an edit to the task's entry under `claude-docs/tasks/`, is tied to it.                                                                        | Inferred  |
| Impact graph changed what was read      | `yes` if, after `npm run review:affected` ran, a file named in its output was read for the first time in that session. The command never ran for a pull request here.                                                                            | Inferred  |
| Rebase conflicts in the stack           | The number of command results in the session that showed a conflict, from rebase, merge, pull, cherry-pick or `gh stack`. The count is per branch, so it repeats on every layer of a stack. `—` when the pull request is in no stack.            | Counted   |
| Graph consulted                         | `yes` if the session called any Graphify tool.                                                                                                                                                                                                   | Counted   |
| Gate runs                               | Runs of the `PR Gate` workflow on the pull request's branch while it was open, re-runs and cancelled runs included, edit and close stand-down runs excluded.                                                                                     | Counted   |

Gate failures that the rule could not decide show `unclear` in both gate-failure columns. A `—` means no record exists, which is not the same as `no`.

How a gate run is classified, and how a stack is found:

- **Stacks** are found from the pull requests' base and head branches: a pull request is in a stack when its base is another pull request's head, or another uses its head as a base. This is a heuristic. The top layer is the one nothing is stacked on, as in `pr-gate.yml`. The layer based on `staging` is the bottom.
- **A run is full** when a build, Vitest, or Playwright job ran in it, or when its pull request is a top layer or a single pull request. Otherwise it is light, which means only format, lint, and type checks ran. This is a heuristic.
- **Run minutes** are the time from a run's start to its last update, not billed time. The repository is public, so GitHub bills 0 minutes, and no private-repository run exists.

Limits of the records:

- Transcripts exist only for 2026-11-18, 2026-11-19, and 2026-12-09 to 2026-12-12. Nothing was saved for 2026-11-20 to 2026-12-08, so zero use of a tool in that time means no record, not no use. The week-two figures are missing.
- 23 of the 132 pull requests have no session tied to them and show `—` in every session column: 11 Dependabot bumps, the pull requests of MC.33 to MC.43, and #1843. The other 109 have at least one.
- Where one session covered several layers of a stack, each layer gets the same counts, so sums over layers count a session more than once.
- Conflict counts say that a conflict happened, not what it cost. The time spent resolving one was not recorded.
- Notes typed in chat are found by a keyword list on the owner's messages, so they can be over- or under-counted.
- Pull requests closed without merging were not looked at.

## The log

| Date       | Pull request | Task          | Lines changed | Minutes to review | Gate failed for a real problem | Gate failed wrongly | Tests-first review changed the criteria | Impact graph changed what was read | Rebase conflicts in the stack | Graph consulted | Gate runs |
| ---------- | ------------ | ------------- | ------------- | ----------------- | ------------------------------ | ------------------- | --------------------------------------- | ---------------------------------- | ----------------------------- | --------------- | --------- |
| 2026-11-19 | #1807        | M17.36        | 1,197         | —                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 1         |
| 2026-11-19 | #1808        | MC.39         | 20            | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 1         |
| 2026-11-19 | #1809        | MC.41         | 45            | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 0         |
| 2026-11-19 | #1810        | MC.33         | 134           | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 0         |
| 2026-11-19 | #1811        | MC.37         | 83            | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 0         |
| 2026-11-19 | #1812        | MC.40         | 65            | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 0         |
| 2026-11-19 | #1813        | MC.36         | 96            | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 0         |
| 2026-11-19 | #1814        | MC.34         | 723           | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 2         |
| 2026-11-19 | #1815        | MC.42         | 524           | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 4         |
| 2026-11-19 | #1816        | MC.43         | 409           | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 2         |
| 2026-11-19 | #1817        | MC.38         | 805           | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 2         |
| 2026-11-19 | #1818        | MC.35         | 491           | —                 | yes                            | no                  | —                                       | —                                  | —                             | —               | 4         |
| 2026-11-19 | #1838        | M17.34        | 1,106         | —                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 2         |
| 2026-11-19 | #1842        | M17.45/MB.303 | 268           | —                 | no                             | no                  | —                                       | no                                 | —                             | no              | 1         |
| 2026-11-19 | #1843        | —             | 99            | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 1         |
| 2026-11-19 | #1845        | M17.37        | 263           | 25                | no                             | no                  | —                                       | no                                 | —                             | yes             | 1         |
| 2026-12-09 | #1846        | Dependabot    | 104           | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 1         |
| 2026-12-09 | #1847        | Dependabot    | 930           | —                 | yes                            | no                  | —                                       | —                                  | —                             | —               | 3         |
| 2026-12-09 | #1848        | Dependabot    | 164           | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 1         |
| 2026-12-09 | #1849        | Dependabot    | 10            | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 1         |
| 2026-12-09 | #1850        | Dependabot    | 22            | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 1         |
| 2026-12-09 | #1851        | Dependabot    | 2             | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 1         |
| 2026-12-09 | #1854        | MC.46         | 65            | —                 | no                             | no                  | no                                      | no                                 | 0                             | yes             | 2         |
| 2026-12-09 | #1855        | MC.48         | 82            | —                 | yes                            | no                  | no                                      | no                                 | 0                             | no              | 4         |
| 2026-12-09 | #1856        | MC.47         | 128           | —                 | yes                            | no                  | no                                      | no                                 | 0                             | yes             | 3         |
| 2026-12-09 | #1857        | MC.58         | 27            | —                 | yes                            | no                  | no                                      | no                                 | 0                             | no              | 3         |
| 2026-12-09 | #1858        | MC.53         | 91            | —                 | yes                            | no                  | no                                      | no                                 | 0                             | no              | 3         |
| 2026-12-09 | #1859        | MC.59         | 81            | —                 | yes                            | no                  | no                                      | no                                 | 0                             | no              | 3         |
| 2026-12-09 | #1860        | MC.49         | 116           | —                 | yes                            | no                  | no                                      | no                                 | 0                             | no              | 3         |
| 2026-12-09 | #1861        | MC.50         | 68            | —                 | yes                            | no                  | no                                      | no                                 | 0                             | no              | 3         |
| 2026-12-09 | #1862        | MC.52         | 13            | —                 | no                             | no                  | —                                       | no                                 | 0                             | no              | 3         |
| 2026-12-09 | #1863        | MC.46         | 19            | —                 | yes                            | no                  | —                                       | no                                 | 0                             | no              | 3         |
| 2026-12-09 | #1864        | MC.48         | 27            | —                 | yes                            | no                  | —                                       | no                                 | 0                             | no              | 3         |
| 2026-12-09 | #1865        | MC.47         | 21            | —                 | yes                            | no                  | —                                       | no                                 | 0                             | no              | 3         |
| 2026-12-09 | #1866        | MC.58         | 166           | —                 | yes                            | no                  | —                                       | no                                 | 0                             | no              | 3         |
| 2026-12-09 | #1867        | MC.53         | 32            | —                 | yes                            | no                  | —                                       | no                                 | 0                             | no              | 3         |
| 2026-12-09 | #1868        | MC.59         | 20            | —                 | yes                            | no                  | —                                       | no                                 | 0                             | no              | 3         |
| 2026-12-09 | #1869        | MC.49         | 45            | —                 | yes                            | no                  | —                                       | no                                 | 0                             | no              | 3         |
| 2026-12-09 | #1870        | MC.50         | 73            | —                 | yes                            | no                  | —                                       | no                                 | 0                             | yes             | 3         |
| 2026-12-09 | #1873        | MC.62         | 30            | 109               | no                             | no                  | —                                       | no                                 | —                             | yes             | 2         |
| 2026-12-09 | #1874        | MC.23         | 299           | 266               | no                             | no                  | —                                       | no                                 | 2                             | yes             | 6         |
| 2026-12-09 | #1875        | MC.25         | 1,361         | 266               | yes                            | no                  | —                                       | no                                 | 2                             | yes             | 11        |
| 2026-12-09 | #1876        | MC.24         | 412           | 266               | unclear                        | unclear             | —                                       | no                                 | 4                             | yes             | 12        |
| 2026-12-09 | #1880        | MB.304        | 85            | 266               | no                             | no                  | —                                       | no                                 | —                             | yes             | 1         |
| 2026-12-09 | #1891        | MC.28–MC.31   | 5,101         | 22                | unclear                        | unclear             | —                                       | no                                 | —                             | yes             | 4         |
| 2026-12-09 | #1892        | MC.63         | 8,711         | —                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 2         |
| 2026-12-09 | #1894        | M17.50        | 27            | —                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 2         |
| 2026-12-09 | #1895        | M17.46        | 378           | 109               | no                             | no                  | —                                       | no                                 | 9                             | yes             | 1         |
| 2026-12-09 | #1896        | M17.47        | 34            | 109               | no                             | no                  | —                                       | no                                 | 9                             | yes             | 1         |
| 2026-12-09 | #1897        | M17.48        | 360           | 109               | no                             | no                  | —                                       | no                                 | 9                             | yes             | 3         |
| 2026-12-09 | #1898        | M17.49        | 426           | 109               | yes                            | no                  | —                                       | no                                 | 9                             | yes             | 4         |
| 2026-12-09 | #1899        | ND.5          | 53            | 109               | no                             | no                  | —                                       | no                                 | 9                             | yes             | 4         |
| 2026-12-09 | #1901        | M14.41/M14.42 | 55            | —                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 2         |
| 2026-12-09 | #1903        | Dependabot    | 10            | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 1         |
| 2026-12-09 | #1904        | Dependabot    | 96            | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 1         |
| 2026-12-09 | #1905        | Dependabot    | 18            | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 1         |
| 2026-12-09 | #1906        | Dependabot    | 10            | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 1         |
| 2026-12-09 | #1907        | Dependabot    | 2,885         | —                 | no                             | no                  | —                                       | —                                  | —                             | —               | 1         |
| 2026-12-09 | #1910        | M17.51        | 259           | 693               | no                             | no                  | —                                       | no                                 | —                             | yes             | 1         |
| 2026-12-09 | #1911        | M17.44        | 728           | 3                 | yes                            | no                  | —                                       | no                                 | 0                             | yes             | 2         |
| 2026-12-09 | #1912        | M17.44        | 46            | —                 | yes                            | no                  | —                                       | no                                 | 0                             | no              | 2         |
| 2026-12-09 | #1913        | M17.44        | 37            | —                 | no                             | no                  | —                                       | no                                 | 0                             | no              | 1         |
| 2026-12-09 | #1914        | M17.44        | 11            | —                 | no                             | no                  | —                                       | no                                 | 0                             | no              | 1         |
| 2026-12-09 | #1915        | M17.44        | 140           | 1                 | no                             | no                  | no                                      | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1916        | M17.44        | 103           | —                 | no                             | no                  | —                                       | no                                 | 0                             | no              | 1         |
| 2026-12-09 | #1917        | M17.44        | 32            | 3                 | no                             | no                  | no                                      | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1918        | M17.44        | 51            | —                 | no                             | no                  | —                                       | no                                 | 0                             | no              | 1         |
| 2026-12-09 | #1919        | M17.44        | 722           | 5                 | no                             | no                  | no                                      | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1920        | M17.44        | 597           | —                 | no                             | no                  | —                                       | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1921        | M17.44        | 16            | —                 | no                             | no                  | —                                       | no                                 | 0                             | no              | 1         |
| 2026-12-09 | #1922        | M17.44        | 2             | —                 | unclear                        | unclear             | —                                       | no                                 | 0                             | yes             | 2         |
| 2026-12-09 | #1924        | M17.51        | 187           | 693               | unclear                        | unclear             | —                                       | no                                 | —                             | yes             | 2         |
| 2026-12-09 | #1926        | M17.44        | 307           | 693               | no                             | no                  | —                                       | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1927        | MC.51         | 169           | —                 | unclear                        | unclear             | yes                                     | no                                 | 5                             | yes             | 1         |
| 2026-12-09 | #1928        | MC.51         | 39            | —                 | no                             | no                  | —                                       | no                                 | 5                             | yes             | 1         |
| 2026-12-09 | #1929        | MC.61         | 377           | —                 | unclear                        | unclear             | —                                       | no                                 | 5                             | yes             | 1         |
| 2026-12-09 | #1930        | MC.51         | 28            | —                 | no                             | no                  | —                                       | no                                 | 5                             | yes             | 1         |
| 2026-12-09 | #1931        | MC.61         | 109           | —                 | no                             | no                  | —                                       | no                                 | 5                             | yes             | 1         |
| 2026-12-09 | #1932        | MC.61         | 34            | —                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 2         |
| 2026-12-09 | #1933        | MC.16         | 421           | 4                 | unclear                        | unclear             | yes                                     | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1934        | MC.16         | 130           | 4                 | unclear                        | unclear             | —                                       | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1935        | MC.16         | 181           | 4                 | unclear                        | unclear             | —                                       | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1936        | MC.16         | 58            | 4                 | unclear                        | unclear             | —                                       | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1937        | MC.16         | 189           | 4                 | yes                            | no                  | —                                       | no                                 | 0                             | yes             | 3         |
| 2026-12-09 | #1941        | MC.27         | 100           | 4                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 2         |
| 2026-12-09 | #1948        | MC.26         | 24            | 4                 | no                             | no                  | yes                                     | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1949        | MC.26         | 653           | 4                 | no                             | no                  | —                                       | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1950        | MC.26         | 1,086         | 4                 | no                             | no                  | —                                       | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1951        | MC.26         | 771           | 4                 | no                             | no                  | —                                       | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1952        | MC.26         | 294           | 4                 | no                             | no                  | —                                       | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1953        | MC.26         | 274           | 4                 | no                             | no                  | —                                       | no                                 | 0                             | yes             | 1         |
| 2026-12-09 | #1977        | M17.53        | 89            | 6                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 1         |
| 2026-12-10 | #1943        | MC.60         | 334           | —                 | unclear                        | unclear             | yes                                     | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1944        | MC.60         | 32            | —                 | unclear                        | unclear             | —                                       | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1945        | MC.60         | 78            | —                 | unclear                        | unclear             | —                                       | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1946        | MC.60         | 47            | —                 | yes                            | no                  | —                                       | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1955        | MC.54         | 1,106         | —                 | no                             | no                  | yes                                     | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1956        | MC.54         | 21            | —                 | no                             | no                  | —                                       | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1957        | MC.54         | 137           | —                 | no                             | no                  | —                                       | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1958        | MC.54         | 85            | —                 | no                             | no                  | —                                       | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1959        | MC.54         | 46            | —                 | no                             | no                  | —                                       | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1960        | MC.54         | 71            | —                 | no                             | no                  | —                                       | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1961        | MC.54         | 2             | —                 | no                             | no                  | —                                       | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1962        | MC.54         | 71            | —                 | no                             | no                  | —                                       | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1963        | MC.54         | 842           | —                 | no                             | no                  | yes                                     | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1964        | MC.54         | 48            | —                 | no                             | no                  | —                                       | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1965        | MC.54         | 629           | —                 | no                             | no                  | —                                       | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1966        | MC.54         | 38            | —                 | no                             | no                  | —                                       | no                                 | 5                             | yes             | 2         |
| 2026-12-10 | #1967        | MC.54         | 23            | —                 | unclear                        | unclear             | —                                       | no                                 | 5                             | yes             | 3         |
| 2026-12-10 | #1971        | M17.20        | 50            | 4                 | unclear                        | unclear             | yes                                     | no                                 | 0                             | yes             | 1         |
| 2026-12-10 | #1972        | M17.20        | 36            | 4                 | unclear                        | unclear             | —                                       | no                                 | 0                             | yes             | 1         |
| 2026-12-10 | #1973        | M17.20        | 598           | 4                 | unclear                        | unclear             | —                                       | no                                 | 0                             | yes             | 1         |
| 2026-12-10 | #1974        | M17.20        | 749           | 4                 | unclear                        | unclear             | —                                       | no                                 | 0                             | yes             | 1         |
| 2026-12-10 | #1975        | M17.20        | 491           | 4                 | yes                            | no                  | —                                       | no                                 | 0                             | yes             | 2         |
| 2026-12-10 | #1978        | MB.305        | 293           | 6                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 1         |
| 2026-12-10 | #1979        | MC.55         | 712           | —                 | yes                            | no                  | —                                       | no                                 | —                             | yes             | 2         |
| 2026-12-10 | #1981        | MB.306        | 168           | —                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 1         |
| 2026-12-10 | #1982        | M14.41        | 686           | —                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 2         |
| 2026-12-10 | #1983        | M14.42        | 335           | —                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 1         |
| 2026-12-10 | #1985        | M14.41        | 28            | —                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 1         |
| 2026-12-10 | #1986        | M17.20        | 665           | 4                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 2         |
| 2026-12-10 | #1988        | MC.65         | 116           | 4                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 1         |
| 2026-12-10 | #1989        | M14.13        | 2,415         | —                 | no                             | no                  | —                                       | no                                 | —                             | no              | 15        |
| 2026-12-10 | #1990        | M14.13        | 2,991         | —                 | no                             | no                  | —                                       | no                                 | —                             | no              | 3         |
| 2026-12-10 | #1991        | M14.13        | 2,618         | —                 | no                             | no                  | —                                       | no                                 | —                             | no              | 1         |
| 2026-12-10 | #1992        | M14.13        | 998           | —                 | no                             | no                  | —                                       | no                                 | —                             | no              | 5         |
| 2026-12-10 | #1993        | M14.13        | 1,002         | —                 | no                             | no                  | —                                       | no                                 | —                             | no              | 5         |
| 2026-12-10 | #1994        | M14.13        | 120           | —                 | no                             | no                  | —                                       | no                                 | —                             | no              | 4         |
| 2026-12-10 | #1995        | M14.13        | 2             | —                 | no                             | no                  | —                                       | no                                 | —                             | no              | 1         |
| 2026-12-11 | #2007        | MC.66         | 597           | —                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 1         |
| 2026-12-11 | #2008        | MC.66         | 263           | —                 | no                             | no                  | —                                       | no                                 | —                             | yes             | 3         |
| 2026-12-12 | #2009        | M14.13        | 12            | —                 | no                             | no                  | —                                       | no                                 | —                             | no              | 1         |

## Evaluation

The keep-or-drop table in the M17.43 entry of `claude-docs/tasks/v1/m17.md` sets, for each part, a number that keeps it and a number that drops it. Each part below gives the number, the rule, and the verdict.

### Top-only gate on a stack: keep

Rule: keep if there is no more than 1 wrong failure in 10 top-layer gate runs, and gate runs per stack fall against one per layer. Drop if it fails correct stacks more often than that, or a lower layer was ever merged alone.

- Wrong failures: 0 by the rule. Another 20 failed runs are `unclear`, because the failing run was the last one on that pull request or no passing run followed it. 18 of them are in stacks, which each merged in one cascade within 14 seconds; the other 2 are on single pull requests.
- Lower layers merged alone: 0.
- Gate runs: across the 12 stacks, 124 runs completed (183 runs minus 59 cancelled), against 169 runs if every layer had run the full gate on every push. Run minutes were 2,302, against about 2,906 for that case (heuristic).
- Billable minutes: 0, because the repository is public and no private run exists. The saving is run time, not money.
- Finding: 43 of 146 runs on lower layers ran the full gate. All 43 ran on 2026-12-09, between 05:49 and 23:40 UTC. Three of their logs were read, and each shows the stack step finding no stack in the event, so it gave the run the full gate. On that day the gate read the stack only from the event, and GitHub often sends the event before it adds the pull request to its stack. MB.305, merged on 2026-12-10, starts a run when a pull request joins its stack and asks GitHub's API when the event carries none (`claude-docs/ci/aggregating-workflows.md`). No lower-layer run has happened since, so the fix has not yet been seen on a live stack.

### Tests-first layer: keep

Rule: keep if reviewing the tests found a wrong or missing criterion on at least 1 in 4 tasks.

- 15 tasks had a tests-first layer. The review changed a criterion on 6: M17.20, MC.54, MC.26, MC.60, MC.16, and MC.51. It did not on the other 9 (inferred, by the rule in the column table).
- 6 of 15 is 40%, above 1 in 4.
- The 9 `no` answers are the weaker figure: they mean no verdict with notes and no task-entry edit was found, which can also mean no record.

### Impact graph (dependency-cruiser): drop

Rule: keep if the graph changed what was read on at least 1 in 4 pull requests. Drop if it never did.

- `npm run review:affected` ran 18 times in all. None of the runs is tied to a reviewed pull request, and its output file, `.review/affected.md`, was never read (0 reads). It changed what was read on 0 pull requests.
- Graphify answers the same question, what a change reaches. It was used on 80 of 109 pull requests with a session. The task says to keep the one used more, so Graphify stays and the impact graph is dropped.

### Stacked pull requests: keep, within the one-pull-request rule

Rule: keep if the median review time per layer is under 15 minutes. Drop if rebase conflicts cost more time than the smaller diffs save.

- The median estimated review time is 4 minutes per layer, over 29 layers that have a figure. Single pull requests had a median of 22 minutes, over 11 with a figure. Both are estimates, and layers of one stack share a figure.
- The drop rule cannot be measured from these records. Conflicts were counted, but the time they cost was not recorded.
- Verdict: keep, within the rule in `CLAUDE.md`: a task is one pull request unless it is over 400 changed lines.

### Plannotator: keep

Rule: keep if notes were sent back to the agent on at least half of the layers that needed changes. Drop if notes ended up typed into chat.

- 13 reviewed units (a stack or a single pull request) needed changes. 12 of them got notes through Plannotator. 2 had notes typed in chat, one of which also had them through Plannotator (heuristic).
- Counted per layer instead, 33 of 34 layers that needed changes had notes through Plannotator, but layers of a stack share one review, so the per-unit figure is the fairer one.

### difftastic: drop

Rule: keep if used on most reviews. Drop if not used after week one.

- Used once, as a setup check on 2026-11-18. Not used on any review. The 4 later mentions only install or configure it.
- Verdict: drop.

### Graphify: keep

Rule: keep if the graph was consulted on at least 1 in 4 reviews.

- Consulted on 40 of 40 pull requests with a Plannotator review, and on 80 of 109 pull requests with a session.
- Verdict: keep.

## Gate runs and minutes per stack

| Stack (lowest PR) | Task   | Layers | Gate runs | Cancelled | Full | Light | Run minutes | One-per-layer runs | One-per-layer minutes (heuristic) |
| ----------------- | ------ | ------ | --------- | --------- | ---- | ----- | ----------- | ------------------ | --------------------------------- |
| #1808             | MC.35  | 11     | 15        | 2         | 4    | 11    | 65          | 13                 | 138                               |
| #1854             | MC.50  | 17     | 51        | 14        | 3    | 48    | 356         | 50                 | 769                               |
| #1874             | MC.24  | 3      | 29        | 17        | 12   | 17    | 118         | 18                 | 261                               |
| #1895             | ND.5   | 5      | 13        | 3         | 13   | 0     | 98          | 13                 | 43                                |
| #1911             | M17.44 | 13     | 16        | 0         | 5    | 11    | 123         | 16                 | 163                               |
| #1927             | MC.51  | 3      | 3         | 0         | 3    | 0     | 42          | 3                  | 49                                |
| #1929             | MC.61  | 2      | 2         | 1         | 2    | 0     | 53          | 2                  | 25                                |
| #1933             | MC.16  | 5      | 7         | 1         | 7    | 0     | 177         | 7                  | 129                               |
| #1943             | MC.60  | 4      | 8         | 3         | 5    | 3     | 196         | 8                  | 278                               |
| #1948             | MC.26  | 6      | 6         | 5         | 6    | 0     | 298         | 6                  | 278                               |
| #1955             | MC.54  | 13     | 27        | 13        | 14   | 13    | 657         | 27                 | 679                               |
| #1971             | M17.20 | 5      | 6         | 0         | 6    | 0     | 119         | 6                  | 94                                |
| All 12            |        | 87     | 183       | 59        | 80   | 103   | 2,302       | 169                | 2,906                             |

Top-only saved minutes in 7 of the 12 stacks and in total: 2,302 run minutes against about 2,906 for one full run per layer per push, about 600 minutes (heuristic). The comparison uses the mean length of the top layer's completed runs, so it is a scale, not a measurement. In stacks where lower layers ran the full gate anyway, the saving is small or negative; those runs came from the stack-step fault above, since fixed, so the saving understates what the gate does now.

## Follow-on tasks

Each part to drop is removed by its own task, or, on the owner's call, in the pull request that wrote this document.

- **Remove the impact graph.** Awaiting the owner's decision. Rollback, from the Rollback table in `review-workflow.md`: revert the pull request that added it, which takes out the `review:affected` script in `package.json`, `scripts/review-affected.mjs` and `scripts/review-affected.d.mts`, `.dependency-cruiser.cjs`, the `dependency-cruiser` dev dependency, and their tests `tests/scripts/review-affected.test.ts` and `tests/dependency-cruiser-config.test.ts`. Also remove the text of step 5 and the impact-graph rows from `review-workflow.md` and `commands.md`.
- **Remove difftastic.** Done in the pull request that wrote this document, by the owner's call. It took difftastic and the `git dft` alias out of `Docker/Dockerfile.node`, its mention out of `.devcontainer/docker-compose.yml`, and the `git dft` text out of `review-workflow.md`, `commands.md`, and `docker.md`, and lowered the download count in `tests/guards/download-checks.test.ts`.
