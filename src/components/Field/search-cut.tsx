'use client';

import { type ReactElement, type ReactNode, createContext, useContext } from 'react';
import { SEARCH_TEXT_MAX_LENGTH } from '@/lib/text-limits';

// A page that cut a long search from its address wraps its list in this, and every search box beneath says so.

const CutContext = createContext(false);

/** Tells every search box beneath it that the page searched with the first part of what the address held. */
export function SearchCutProvider({
  cut,
  children,
}: {
  cut: boolean;
  children: ReactNode;
}): ReactElement {
  return <CutContext value={cut}>{children}</CutContext>;
}

/**
 * The note a search box draws under itself, and the id its `aria-describedby` adds to what it already
 * carries. Both are empty when the page cut nothing.
 */
export function useSearchCutNote(boxId: string): {
  describedBy: string | undefined;
  note: ReactElement | null;
} {
  const cut = useContext(CutContext);
  if (!cut) return { describedBy: undefined, note: null };
  const id = `${boxId}-cut`;
  return {
    describedBy: id,
    note: (
      <p className="field__hint" id={id}>
        The search uses its first {SEARCH_TEXT_MAX_LENGTH} characters.
      </p>
    ),
  };
}
