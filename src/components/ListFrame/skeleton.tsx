import type { ReactElement, ReactNode } from 'react';
import StackTable from '../DataTable';
import type { ColumnSort, StackColumn } from '../DataTable/types';
import IngredientCardList from '../IngredientCardList';
import { IngredientCardSkeleton } from '../IngredientCard/skeleton';
import { SpellCardSkeleton } from '../SpellCard/skeleton';
import { ListFilterFrame } from './filter-frame';
import type { ListBodySkeletonProps } from './types';

export { ListFilterFrame };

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
