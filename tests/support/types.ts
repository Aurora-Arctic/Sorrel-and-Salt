import type { QueryClient } from '@tanstack/react-query';
import type { RenderOptions } from '@testing-library/react';
import type { StockState } from '@/components/StockBadge/types';
import type { UseFormReturn } from 'react-hook-form';
import type { FormHistory, UseFormHistoryOptions } from '@/components/Field/types';
import type { KeyObject } from 'node:crypto';
import type { GroupedValueKind } from '@/components/GroupedValueForm/types';
import type {
  GroupedValueGroupOption,
  GroupedValueListEntry,
} from '@/components/GroupedValueList/types';
import type { users } from '@/modules/identity/schema/users';
import type { ViteUserConfig } from 'vitest/config';
import type { ReactElement, ReactNode } from 'react';
import type { Mock } from 'vitest';

export interface Profile {
  /** The provider's own stable account id. */
  sub: string;
  /** Absent or `null`: the provider shared no address, as Discord and Facebook can. */
  email?: string | null;
  verified: boolean;
}

export type SessionUser = Pick<typeof users.$inferSelect, 'id' | 'role'>;

export type TestConfig = NonNullable<ViteUserConfig['test']>;

export interface WorkerEnv {
  DATABASE_URL?: string;
  VITEST_POOL_ID?: string;
  [key: string]: string | undefined;
}

export interface Story {
  /** The story's number in §10. 35–46 are v2 and never appear. */
  id: number;
  title: string;
}

export type StoryState = 'passed' | 'failed' | 'skipped';

export interface StoryObservation {
  storyId: number;
  state: StoryState;
  /** Failed only because it passed on a retry: a flake, which counts as failing. */
  flaky?: boolean;
  file: string;
}

export type StoryStatus = 'passed' | 'failed' | 'skipped' | 'untested';

export interface StoryEntry extends Story {
  section: string;
  status: StoryStatus;
  files: string[];
  flaky: boolean;
}

export interface UnknownStory {
  id: number;
  file: string;
}

export interface Checklist {
  stories: StoryEntry[];
  unknown: UnknownStory[];
  counts: Record<StoryStatus, number>;
  total: number;
}

export interface StoryReporterOptions {
  outputFile?: string;
}

export interface NavigatingProps {
  push: Mock;
  children: ReactNode;
  arrives?: Promise<void>;
}

export type AuthInstance = (typeof import('@/lib/auth'))['auth'];

/** What the reset answered when a form of a stored identifier was posted to it as a token. */
export interface PostedForm {
  form: string;
  status: number;
  code: string | undefined;
}

export interface Diagnostic {
  code: string;
  filename: string;
  help?: string;
}

export interface ProbeSet {
  name: string;
  probes: ReadonlyMap<string, string>;
  directories: string[];
  files: string[];
}

interface GroupedValue {
  id: string;
  name: string;
  description: string;
  groupId: string;
}

export interface GroupedValueFormSubject {
  kind: GroupedValueKind;
  noun: string;
  groupLabel: string;
  groups: readonly [{ id: string; name: string }, { id: string; name: string }];
  value: GroupedValue;
  create: { operation: string; data: Record<string, unknown> };
  remove: { operation: string; data: Record<string, unknown> };
  slugClash: { name: string; message: string };
}

export type GroupedValueFormCase = [
  title: string,
  run: (subject: GroupedValueFormSubject) => void | Promise<void>,
];

export interface GroupedValueListSubject {
  kind: GroupedValueKind;
  path: string;
  filterName: string;
  groupLabel: string;
  groupParam: string;
  entries: readonly [GroupedValueListEntry, GroupedValueListEntry];
  groups: readonly [GroupedValueGroupOption, GroupedValueGroupOption];
  query: string;
}

export interface CachedEntry {
  body: string;
  tags: readonly string[];
}

export interface CachedDeclaration {
  keyParts: readonly string[];
  tags: readonly string[];
  revalidate: number | false | undefined;
}

export interface TemplateBuildRegistry {
  __sorrelTemplateBuilds?: WeakMap<object, Promise<void>>;
}

interface FilterShown {
  list: ReactElement;
  sends: string;
}

export interface FilterFormSubject {
  label: string;
  path: string;
  searchLabel: string;
  /** The search box's role when it is not a plain `searchbox`: the compendium's typeahead is a `combobox`. */
  searchRole?: 'combobox';
  push: Mock;
  none: FilterShown;
  shown: FilterShown;
  alone: readonly FilterShown[];
  searched: string;
  /** The list as the page draws it once `searched` arrives: the filter shown, its text now "Two words". */
  searchedList: ReactElement;
}

export type FilterFormCase = [
  title: string,
  run: (subject: FilterFormSubject) => void | Promise<void>,
];

export interface QueryOptions extends Omit<RenderOptions, 'wrapper'> {
  /** A client the test made, to seed or read its cache; each call makes its own when none is given. */
  client?: QueryClient;
}

// One table of jar states, each with the badge it must show. The rule is written twice (`stockState` in
// `src/components/StockBadge/` and `holdsJarLowOrOut` in the ingredients repository), so both tests walk this
// list (claude-docs/components/stock-badge.md).

export interface JarState {
  readonly label: string;
  readonly name: string;
  readonly quantity: number | null;
  readonly threshold: number | null;
  readonly expected: StockState;
}

// What a preloading test needs: control over when the page counts as loaded and idle, the three intents a
// person shows towards a control, and a count of which deferred modules have been evaluated.

export type ReadyState = DocumentReadyState;

export interface IdleStub {
  /** Idle callbacks asked for and not yet run or cancelled. */
  pending: () => number;
  /** Runs every pending idle callback, as a browser does once it is idle. */
  runIdle: () => void;
}

// One merged report, as `playwright merge-reports` writes it from every shard's blob: each file once,
// each test with its results and their durations in milliseconds. A test with `failed` failed with that
// message; `tags` are written as the report writes them, without their `@`.
export type TimedTest = { title: string; ms: number; failed?: string; tags?: string[] };

export interface ProbeValues {
  title: string;
  kind: string;
  items: { value: string }[];
  note: string;
  level: number;
}

export interface ProbeHandles {
  methods: UseFormReturn<ProbeValues>;
  history: FormHistory;
}

export interface ProbeProps {
  enabled?: boolean;
  ignore?: (target: HTMLElement) => boolean;
  onRestored?: UseFormHistoryOptions['onRestored'];
  skip?: (name: string) => boolean;
  onHandles?: (handles: ProbeHandles) => void;
  openCombobox?: boolean | 'highlighted';
  buttons?: boolean;
  items?: ProbeValues['items'];
}

export interface Node {
  type: string;
  [key: string]: unknown;
}

// The workflows under .github/, read as GitHub Actions reads them: `${{ }}` expressions evaluated against
// the contexts a test sets up, a matrix expanded into its jobs, an `if:` with its implicit `success()`,
// and a `run:` script executed by bash with stub commands on PATH. Paths under /app, where every job
// checks the repository out, are rewritten to a directory the test owns.

export type Value = unknown;

export type Context = Record<string, Value>;

/** The job's or the step's state that the status functions read. */
export interface Status {
  success: boolean;
  failure: boolean;
  cancelled?: boolean;
}

export interface Step {
  id?: string;
  name?: string;
  if?: string | boolean;
  uses?: string;
  run?: string;
  with?: Record<string, Value>;
  env?: Record<string, Value>;
  shell?: string;
  'continue-on-error'?: Value;
}

export interface Job {
  name?: string;
  if?: string | boolean;
  needs?: string | string[];
  uses?: string;
  with?: Record<string, Value>;
  strategy?: { matrix?: Record<string, Value> | string; 'fail-fast'?: Value };
  outputs?: Record<string, string>;
  env?: Record<string, Value>;
  defaults?: { run?: { shell?: string; 'working-directory'?: string } };
  'continue-on-error'?: Value;
  permissions?: Record<string, string>;
  concurrency?: { group?: string; 'cancel-in-progress'?: Value };
  steps?: Step[];
}

export interface Input {
  type?: string;
  default?: Value;
  required?: boolean;
}

export interface Workflow {
  on: {
    workflow_call?: {
      inputs?: Record<string, Input>;
      outputs?: Record<string, { value: string }>;
    };
  };
  concurrency?: { group?: string; 'cancel-in-progress'?: Value };
  permissions?: Record<string, string>;
  jobs: Record<string, Job>;
}

export interface Action {
  inputs?: Record<string, Input>;
  outputs?: Record<string, { value: string }>;
  runs: { steps: Step[] };
}

export interface MatrixRun {
  matrix: Record<string, Value>;
  strategy: Record<string, Value>;
}

export interface ScriptRun {
  status: number | null;
  log: string;
  outputs: Record<string, string>;
}

// ---------------------------------------------------------------------------
// Artifacts.

export interface Upload {
  /** The step that uploads, inside a local composite action when one wraps it. */
  step: Step;
  name: string;
  path: string;
}

export interface Download {
  step: Step;
  name: string;
  pattern: string;
  path: string;
  mergeMultiple: boolean;
}

// ---------------------------------------------------------------------------
// Running a job, and a called workflow, step by step.

export interface StepRecord {
  outcome: string;
  conclusion: string;
  outputs: Record<string, string>;
}

/**
 * What a `uses:` step does in a test: its outcome and outputs, or undefined to let the model run it,
 * which runs a local composite action's own steps and passes any other action.
 */
export type UsesHandler = (
  step: Step,
  context: Context,
  root: string,
) =>
  | Promise<{ outcome: 'success' | 'failure'; outputs?: Record<string, string> } | undefined>
  | { outcome: 'success' | 'failure'; outputs?: Record<string, string> }
  | undefined;

export interface RunOptions {
  context: Context;
  root: string;
  stubs?: Record<string, string>;
  /** The process environment every script sees, beneath its job's and its step's. */
  env?: Record<string, string>;
  uses?: UsesHandler;
}

export interface JobResult {
  /** The job's own result, its check's: failure when a step concluded failure. */
  result: 'success' | 'failure' | 'skipped';
  /** The job's `continue-on-error`, which keeps its failure from failing the workflow run. */
  continues: boolean;
  outputs: Record<string, string>;
  steps: Record<string, StepRecord>;
  log: string;
}

export interface Walk {
  /** Follow a dynamic `import()` with a literal specifier, as well as the static imports. */
  dynamic: boolean;
}

export interface FirstLoad {
  /** Every file the route's first-load scripts are built from. */
  files: Set<string>;
  /** How the route reaches a file, from one of its own files, for a failure to name. */
  chain: (file: string) => string;
}

export interface Box {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

export type Matrix = [number, number, number, number, number, number];

export type Vector = [number, number];

export interface Drawn {
  fills: Box[];
  clips: Box[];
  strokes: { from: [number, number]; to: [number, number] }[];
  strokeInks: number[][];
  // up and right are the directions, on the page, of the image's top and of its right-hand side.
  // textsBefore and pathsBefore count the text runs and filled paths drawn before the image.
  images: {
    name: string;
    box: Box;
    up: Vector;
    right: Vector;
    textsBefore: number;
    pathsBefore: number;
  }[];
  textRuns: number;
  operators: Set<string>;
  fillInks: number[][];
  pathInks: number[][];
  pathBoxes: Box[];
  textInks: number[][];
}

export type ImageKind = 'salt' | 'sorrel' | 'shadow';

// .github/scripts/lib/pr-comment.cjs as the pr-comment action loads it, and a fake GitHub that keeps one pull
// request's comments, so a test proves a comment by the bodies it leaves.

export type Comment = {
  id: number;
  node_id: string;
  body: string;
  minimized: boolean;
  issue: number;
};

export type Lib = {
  inputsFromEnv: (env: Record<string, string>) => unknown;
  postComment: (options: {
    github: unknown;
    context: unknown;
    core: unknown;
    inputs: unknown;
    readFile?: (file: string) => string;
    sleep?: (ms: number) => Promise<void>;
    random?: () => number;
    maxAttempts?: number;
  }) => Promise<string>;
};

/** One row of a sectioned comment's table: a section's, or a shard's sub-row (`↳`) beneath it. */
export type Row = {
  label: string;
  /**
   * The shard's index when the row is a numbered sub-row ("↳ Shard 2 of 3"), `'sweep'` for the gate's
   * accessibility sweep sub-row ("↳ Accessibility Sweep"), else null.
   */
  shard: number | 'sweep' | null;
  /** The count a numbered sub-row's label gives ("of 3"), else null. */
  of: number | null;
  status: string;
  result: string;
};

export type Section = { status: string; summary: string; block: string };

// A software authenticator the plugin's own verification checks: ES256 (COSE alg -7), "none" attestation.

export type Options = { challenge: string; rpId?: string; rp?: { id: string } };

export type SoftKey = {
  readonly credentialId: string;
  readonly privateKey: KeyObject;
  readonly publicCose: Uint8Array;
  counter: number;
};

// The `dom` project fails a test that logs a console error or warning it did not declare (installed by
// setup-dom.ts). The console methods are replaced by hand, not spied: `vi.restoreAllMocks()` would switch a
// spy guard off, and a test's own spy would restore to this wrapper rather than the bare console.

export type Level = 'error' | 'warn';

export type Declaration = { level: Level; pattern: RegExp; matched: boolean };

/** A `vi.fn()` read whose calls a search-cap test inspects (`search-cap.ts`). */
export type MockedRead = { mock: { calls: readonly (readonly unknown[])[] } };

/** A page that reads a search from its address, as `itCutsALongSearch` drives it. */
export interface PageSearch {
  /** Renders the page with `text` as the search in its address. */
  open: (text: string) => Promise<unknown>;
  /** The search text of every read the page made that searched. */
  searched: () => readonly unknown[];
  /** The page's search box. */
  box: () => HTMLElement;
}
