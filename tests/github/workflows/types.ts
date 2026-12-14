import type { Workflow, TimedTest } from '../../support/types';

export type Stack = { position: number; size: number; base: { sha: string } } | null;

/**
 * GitHub's answer to `gh api repos/<repo>/pulls/<n>`: the pull request, with `stack` only when it is
 * in one. `unreachable` stands for an API that cannot be read.
 */
export type PullAnswer =
  | {
      stack?: {
        base: { ref: string; sha: string };
        id: number;
        number: number;
        position: number;
        size: number;
      };
    }
  | 'unreachable';

export type Need = { result: string; outputs?: Record<string, string> };

/** One shard job's call of its suite: the npm script, the arguments it hands Playwright, and its environment. */
export type SuiteCall = { script: string; args: string[]; env: Record<string, string> };

export type Matcher = RegExp | string | (RegExp | string)[] | undefined;

export type Artifact = { name: string; files: Record<string, string> };

// ---------------------------------------------------------------------------
// The Playwright shards, joined in playwright-coverage.yml, as pr-gate calls it after both suites: each
// suite's blobs merged with its own config, its comment section written, and the job failed when the gate
// suite failed and never for the stories.

export type Suite = 'playwright' | 'stories';

export type Story = { id: string; title: string; status: 'passed' | 'failed'; section: string };

/** One shard's blob: its share of the report, and for the stories its share of the checklist. */
export type ShardReport = {
  files: { file: string; tests: TimedTest[] }[];
  duration: number;
  stories?: Story[];
};

/** What each shard (by its 0-based index) left as its blob; `null` when it left none. */
export type Shards = (index: number) => ShardReport | null;

export interface Join {
  /** pr-gate's path filters, each on unless given. */
  filters?: Record<string, string>;
  /** The result of pr-gate's `playwright` and `stories` jobs, success unless given. */
  results?: Partial<Record<Suite, string>>;
  shards?: Partial<Record<Suite, Shards>>;
  /** playwright.yml as the run has it, the repository's unless given. */
  playwright?: Workflow;
  /** Outputs of a suite's called workflow set over what it gives. */
  outputs?: Partial<Record<Suite, Record<string, string>>>;
  /** Coverage downloads that fail, by their artifact pattern. */
  lostDownloads?: string[];
  env?: Record<string, string>;
}

/** What one shard's run leaves: its Playwright JSON report, for a story shard its checklist, and whether it failed. */
export type ShardRun = { report: unknown; checklist?: unknown; failed?: boolean };

/** What deploy.yml's `resolve-target` hands migrate.yml: the Vercel environment and the git branch deployed. */
export type DeployTarget = { environment: 'preview' | 'production'; branch: string };

export interface Step {
  id?: string;
  name?: string;
  run?: string;
}

/** One Neon branch as the API lists it, and as the tests' fake Neon keeps it. */
export interface NeonBranch {
  id: string;
  name: string;
  default: boolean;
  parent_id?: string;
  expires_at?: string;
}

/** What one run of neondatabase/create-branch-action was handed, and whether it made a new branch. */
export interface BranchCreation {
  inputs: Record<string, string>;
  created: boolean;
}

/** One Vercel deployment as `vercel list --json` prints it: its id, its URL and the `--meta` it was made with. */
export interface Deployment {
  id: string;
  url: string;
  meta: Record<string, string>;
}

/** What the stubbed Neon API answers to a workflow step's calls. */
export type NeonStub = {
  snapshots?: string[];
  schedule?: unknown[];
  writeFails?: boolean;
  writeBody?: string;
};
