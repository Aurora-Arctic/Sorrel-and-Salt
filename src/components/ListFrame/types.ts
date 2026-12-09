import type { StackRowKind } from '../DataTable/types';

import type { ReactNode } from 'react';

/**
 * How a list moves to another page: `soft` (client-side, in a transition), `page` (soft, keeps the reader at the list) or `full` (whole load, which reruns the admin layout's guard)
 * (claude-docs/components/pager.md).
 * (claude-docs/components/list-frame.md, "Contracts").
 */
export type ListNavigationKind = 'soft' | 'page' | 'full';

export interface ListNavigation {
  /** True from a filter's or a pager's press until the new page renders, or the browser leaves. */
  pending: boolean;
  /**
   * True only while a filter's soft navigation is pending: the search itself is on its way, not just
   * another page of the same one. A pager press leaves it false, so the search sentence does not retype.
   */
  searching: boolean;
  target?: string;
  go: (href: string, kind: ListNavigationKind) => void;
  heldHeight?: number;
}

export interface ListFrameProps {
  /** The list's own root class, beside `list-frame`: "user-list". */
  className?: string;
  /** Draws the list as a placeholder: its controls disabled and the whole frame hidden from assistive technology, for a skeleton. */
  disabled?: boolean;
  /** The filter, then the `ListBody`. */
  children: ReactNode;
}

export interface ListBodyProps {
  /** What the body draws while another page is on its way: the list's own placeholder. */
  skeleton: ReactNode;
  /** The table or its empty state, then the pager: what the skeleton stands in for. */
  children: ReactNode;
}

export interface ListBodySkeletonProps {
  /** The list's name, as the page's own: "Users". */
  label: string;
  /** A table's column headings, drawn over placeholder rows; absent, the list is cards. */
  headings?: readonly string[];
  /** The headings that are action columns (Edit, Revoke), whose cells carry no bar. */
  actions?: readonly string[];
  /** The headings drawn for a screen reader alone, as the page's pencil column is. */
  hidden?: readonly string[];
  /** A table: which list it is, so each placeholder row stacks as a card as tall as that list's real row (`$stack-row-skeleton-heights`). */
  rowKind?: StackRowKind;
  /** Which card the cards are: a coven's ingredient (the default), a compendium entry's or a spell's. */
  card?: 'cupboard' | 'compendium' | 'spell';
  /** With `card="spell"`: the cards are drafts, which stand taller than complete ones. */
  draft?: boolean;
  /** The cards' density; the coven lists open compact. */
  density?: 'regular' | 'compact';
  /** The headings the real table sorts by, drawn with their arrows and the phone's sort select. */
  sortable?: readonly string[];
  /** The real table's modifier classes (`data-table--roomy`, `data-table--nowrap`), so its rows stand as tall and as wide. */
  tableClassName?: string;
  /** A class for a heading and its cells, as the real column carries, so the skeleton's cells wrap and size as the page's do. */
  columnClasses?: Readonly<Record<string, string>>;
  /** How many rows or cards. Default 6. */
  count?: number;
}
