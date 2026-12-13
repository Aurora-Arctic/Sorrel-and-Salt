// Every lookup that finds no Project of its own falls back to the one Project marked `default`, whatever its
// place in the list, the configured list's or a list passed in.

export type Project = { slug: string; prefix: string; milestonePrefix: string; default?: boolean };

export type Wave = { letter: string | undefined; number: number };

export type Lookup<T> = (key: T, projects?: Project[]) => Project | null;

export type Issue = { number: number; title: string; milestone: string | null; state?: string };

// The Project writes: Status and Estimate through `gh project item-edit`, and
// `place`'s adds and removals. The stub keeps a small board that the writes
// change, so a read after a write sees it, as GitHub's would.

export type BoardItem = {
  id: string;
  project: number;
  status: string | null;
  estimate: number | null;
};

export type Field = { id?: string; name?: string; options?: { id: string; name: string }[] };

/** What a `db:drop` run in a child process left: its exit code and everything it printed. */
export type DropRun = { code: number | null; output: string };

/** What an `e2e-servers.ts` run in a child process left: its exit code (null when it had to be stopped) and everything it printed. */
export type ServersRun = { code: number | null; output: string };
