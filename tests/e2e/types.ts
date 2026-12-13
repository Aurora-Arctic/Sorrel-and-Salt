import type { Locator } from '@playwright/test';

/** A mailed message, as a spec reads it. */
export type MailpitMessage = {
  from: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
};

// Mailpit's REST API answers in its own capitalisation: an address, a search
// hit, and the message a hit's id fetches.
type Address = { Address: string };
export type Summary = { ID: string };
export type Detail = { From: Address; To: Address[]; Subject: string; Text: string; HTML: string };

/** `process.env` satisfies it; named so a test can pass a two-key literal. */
export interface SlotEnv {
  E2E_WORKERS?: string;
  TEST_PARALLEL_INDEX?: string;
  [key: string]: string | undefined;
}

/** The clock the reclone's warm-up reads and sleeps on; a test passes a fake one. */
export interface WarmUpClock {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

export type Box = NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>;

/** One failed axe rule on one element, named so a report can say where. */
export interface AxeFinding {
  rule: string;
  impact: string;
  help: string;
  selector: string;
}

export interface GraphqlAnswer {
  data?: Record<string, unknown> | null;
  errors?: { message: string; extensions?: { code?: string } }[];
}

/** What happens to a Next.js prefetch request: refused, let through, or held with the navigations. */
export type PrefetchHandling = 'abort' | 'pass' | 'hold';

export type ReadPage = { hrefs: string[]; numbers: number[] };

// The accessibility sweep's scan list: every route and modal, each with the people it is scanned as.
// tests/e2e/axe.spec.ts scans it; tests/guards/axe-scans.test.ts fails on a page, a §9 route (design/routes.md) or a
// modal file with no entry. Plain data, with no Playwright import, so the Vitest guard can read it.

/** Who a scan signs in as. Coven roles are the schema's; `user` holds no coven seat. */
export type Persona =
  | 'signedOut'
  | 'user'
  | 'invitee'
  | 'unverified'
  | 'unagreed'
  | 'heldBackKeeper'
  | 'pausedAccount'
  | 'pausedMember'
  | 'observer'
  | 'practitioner'
  | 'steward'
  | 'curator'
  | 'keeper';

export interface RouteScan {
  /** The address pattern, as §9 (claude-docs/design/routes.md) writes it: route groups and parallel-route slots left out. */
  route: string;
  /** Everyone the page is scanned as; empty only for a route §9 names that has no page yet. */
  as: readonly Persona[];
  /** In §9 but with no `page.tsx`: listed so the guard sees it, and scanned once it is built. */
  unbuilt?: true;
  /** The status the page answers with when it is not a success: the page for an address nothing else answers is a 404. */
  status?: 404;
}

export interface ModalScan {
  /** What the spec calls the scan; one source file may draw several modals. */
  id: string;
  /** The file under src/ whose `<Modal>`, `<RouteModal>`, `<ModalButton>`, `<dialog>` or `role="dialog"` it opens. */
  source: string;
  as: Persona;
}

/** One test of the sweep: a run of scans signed in as one person. */
export interface SweepTest {
  title: string;
  kind: 'pages' | 'modals';
  as: Persona;
  scans: readonly string[];
}

// Each document page's sections and sources as the reader meets them (claude-docs/design-decisions/support.md, "A keeper editor for the site's documents").

export interface Section {
  heading: string;
  parts?: readonly string[];
}

export interface DocumentShape {
  path: string;
  sections: readonly Section[];
  cites: readonly number[];
}

export interface Series {
  label: string;
  values: number[];
}

export interface Probe {
  freeze(): number;
  series(selector: string | null, times: number[]): Series[];
  widths(selector: string, times: number[]): number[];
  filteredAfter(after: number): { offenders: string[]; filtered: number; later: number };
}

export type Press = { nav?: string; link: string };

export interface Line {
  width: number;
  style: string;
  color: string;
}

export interface Drawn {
  color: string;
  background: string;
  content: string;
  borders: Line[];
  outline: Line;
}

export type Point = { x: number; y: number };

export type Role = 'owner' | 'viewer';

/** Everything one sweep test scans over, seeded fresh for it: one coven, its spells and ingredients, and the tokens the token pages read. */
export interface World {
  tag: string;
  coven: { id: string; slug: string; name: string };
  /** The coven's members by role, and the paused practitioner. */
  members: { steward: string; practitioner: string; observer: string; paused: string };
  /** A second coven the steward holds, which holds the compendium entry too. */
  second: { id: string; slug: string };
  compendium: { name: string; slug: string; ingredientId: string };
  local: { name: string; ingredientId: string };
  spell: { id: string; title: string };
  draftId: string;
  /** A shipped help guide, which the keeper's edit page opens. */
  helpArticleId: string;
  /** Who the test signs in as, made by `signIn`. */
  userId?: string;
  email?: string;
  tokens: { invite: string; card: string; supportView?: string };
  supportRequestId?: string;
}

/** One place the sweep could not scan, with what the page held, so the opener can be corrected. */
export interface Unreached {
  scan: string;
  error: string;
  page: string;
}

export interface SweepResult {
  persona: Persona;
  findings: (AxeFinding & { scan: string; theme: 'dark' | 'light' })[];
  unreached: Unreached[];
}

/** A sortable row, its grip and its Move buttons, as a spec finds them. */
export interface SortableRow {
  row: Locator;
  grip: Locator;
  up: Locator;
  down: Locator;
}

export type Rgba = [number, number, number, number];

/** Where a keeper tab strip opens: at its start, or scrolled so the current tab shows at its right-hand edge. */
export type TabStripOpens =
  /** The current tab fits with the row at its start. */
  | { at: 'start' }
  /** The current tab is hidden at the start; `pastCentre` says centring it would scroll further than the right edge does. */
  | { at: 'end'; pastCentre: boolean };
