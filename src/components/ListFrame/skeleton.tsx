import type { ReactElement, ReactNode } from 'react';
import StackTable from '../DataTable';
import type { ColumnSort, StackColumn, StackRowKind } from '../DataTable/types';
import IngredientCardList from '../IngredientCardList';
import { IngredientCardSkeleton } from '../IngredientCard/skeleton';
import { SpellCardSkeleton } from '../SpellCard/skeleton';
import { ListFilterFrame } from './filter-frame';

export { ListFilterFrame };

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

// A sortable heading's orders for a table on its way, which nothing follows.
const PLACEHOLDER_SORT: ColumnSort = {
  href: { ascending: '/', descending: '/' },
  labels: { ascending: 'A to Z', descending: 'Z to A' },
};

// A list's rows with nothing in them yet: its table's real headings over placeholder rows, or empty
// cards, so the list keeps its place when the rows arrive. The filter row is not part of it.
export const ListBodySkeleton = ({
  label,
  rowKind,
  headings = [],
  actions = [],
  hidden = [],
  card = 'cupboard',
  draft = false,
  density,
  tableClassName,
  sortable = [],
  columnClasses = {},
  count = 6,
}: ListBodySkeletonProps): ReactElement => {
  const cardAt = (at: number) =>
    card === 'spell' ? (
      <SpellCardSkeleton key={at} draft={draft} />
    ) : (
      <IngredientCardSkeleton key={at} kind={card} />
    );
  if (!headings.length) {
    return (
      <IngredientCardList label={label} density={density}>
        {Array.from({ length: count }, (_, at) => cardAt(at))}
      </IngredientCardList>
    );
  }
  const columns: StackColumn<never>[] = headings.map((heading) => ({
    heading,
    cell: () => null,
    ...(actions.includes(heading) && { action: 'corner' as const }),
    ...(hidden.includes(heading) && { hiddenHeading: true }),
    ...(sortable.includes(heading) && { sort: PLACEHOLDER_SORT }),
    ...(columnClasses[heading] && {
      className: columnClasses[heading],
      headingClassName: columnClasses[heading],
    }),
  }));
  return (
    <StackTable
      columns={columns}
      rows={[]}
      rowKey={() => ''}
      empty=""
      aria-label={label}
      pendingRows={count}
      pendingKind={rowKind}
      className={tableClassName}
    />
  );
};

// A whole list page with nothing in it yet.
export const ListSkeleton = ({
  filter,
  className,
  ...body
}: ListBodySkeletonProps & { filter: ReactNode; className?: string }): ReactElement => (
  <ListFilterFrame filter={filter} className={className}>
    <ListBodySkeleton {...body} />
  </ListFilterFrame>
);
