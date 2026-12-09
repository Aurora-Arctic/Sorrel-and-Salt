import type { Persona } from '../e2e/types';

export interface Endpoint {
  path?: string;
  options?: { body?: { shape?: Record<string, unknown> } };
}

export interface SharedMock {
  /** The support module every test uses instead. */
  home: string;
  /** The names `home` must export. */
  exports: string[];
  /** True of a test file that writes its own copy. */
  copies: (text: string) => boolean;
  /** Copies in each shape tests write them, which `copies` must catch. */
  copy: string[];
  /** The shared form, which `copies` must let through. */
  shared: string;
}

// The accessibility sweep's tests, as tests/e2e/axe-scans.ts plans them: one test per route group or modal group
// and per person, so `fullyParallel` can spread the sweep across workers and shards instead of one test holding
// every page a person sees. Each test signs in once, as one person, so it never mixes two people's scans.

export type SweepTest = {
  title: string;
  kind: 'pages' | 'modals';
  as: Persona;
  scans: readonly string[];
};

// The shape the specs import. Each width is in CSS pixels.
export interface BreakpointFile {
  // The one phone width outside the list.
  PHONE_WIDTH: number;
  // The desktop project's own window width (playwright.config.ts runs Desktop Chrome).
  DESKTOP_WIDTH: number;
  // Window widths a media query turns on. A key past these three is any other edge a stylesheet has.
  BREAKPOINTS: { phone: number; tablet: number; pageWithNavWide: number } & Record<string, number>;
  // A width inside a band rather than on its edge: above the phone edge, at or under the tablet edge.
  BAND_WIDTHS: { tablet: number };
  // The page header's own container widths: every edge a `page-header` container query has, once each.
  PAGE_HEADER: Record<string, number>;
  // What a page column takes off the window before the page header: its inline padding, both sides.
  PAGE_HEADER_GUTTER: number;
  // Widths that are not an edge: a shipped bug's width, or one a fixed reason names.
  PURPOSE_WIDTHS: Record<string, number>;
}

// ---------------------------------------------------------------------------------------------------
// The specs' widths, followed from each `setViewportSize` call back to where the width is written.

// The parser's ESTree nodes, loosely: the guard reads a handful of fields by node type.
export interface Node {
  type: string;
  start: number;
  end: number;
  [field: string]: unknown;
}

export interface Source {
  file: string;
  code: string;
  program: Node;
  parents: WeakMap<Node, Node>;
}

// A step into a value: a named property, an array index, or any element or property at all.
export type Step = { prop: string } | { index: number } | 'each';

// Where a width was found to come from. `ok` is the breakpoint file or the page's own size read back.
export interface Leaf {
  ok: boolean;
  source: Source;
  node: Node;
  reason: string;
}

export type Binding =
  | { kind: 'import'; source: string; imported: string }
  | { kind: 'value'; init: Node | undefined; steps: Step[]; defaults: Default[] }
  | { kind: 'each'; of: Node; steps: Step[]; defaults: Default[] }
  | { kind: 'param'; fn: Node; index: number; steps: Step[]; defaults: Default[] }
  | { kind: 'other' };

// A default in a pattern stands for the value the steps after it then read into.
export interface Default {
  node: Node;
  steps: Step[];
}

// A web API not yet widely available may be used only behind a `typeof` or `in` check on the same line (claude-docs/styling.md, "Binding rules"; claude-docs/design-decisions/ui.md, "The browser floor").
// The list prunes itself: an entry fails with "delete this entry" once its `web-features` id is widely available.

export interface PastTheFloor {
  pattern: RegExp;
  feature: string;
}

export interface Project {
  test: { name: string; include: string[]; exclude?: string[] };
}

export type Host = 'main' | 'coven' | 'admin' | 'help';

// One section of `.opencode/rule-index.md`: the rule file its heading links to, and the globs listed under it.
export interface RuleIndexSection {
  rule: string;
  globs: string[];
}

export interface RuleIndex {
  preamble: string;
  sections: RuleIndexSection[];
}

export type RuleIndexMismatch =
  | { kind: 'missing'; rule: string }
  | { kind: 'unknown'; rule: string }
  | { kind: 'globs'; rule: string; expected: string[]; indexed: string[] }
  | { kind: 'no-instruction' };

/** The keys of a compose service the dev container guards read. */
export interface ComposeService {
  command?: unknown;
  environment?: Record<string, string>;
  volumes?: unknown[];
  cap_add?: unknown;
  devices?: unknown;
  privileged?: unknown;
}
