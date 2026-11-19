'use client';

import { createContext, type MouseEvent, type ReactElement, useContext } from 'react';
import { cx } from '@/lib/class-names';
import { ReorderButton } from '../IconTip';
import type { ReorderModeProps, ReorderModeValue, ReorderToggleProps } from './types';
import './index.scss';

// The Guides bar's Reorder toggle, for a list drawn differently while it is reordered; every other sortable list shows
// its Move buttons without one (claude-docs/components/reorder-mode.md).

const ReorderModeContext = createContext<ReorderModeValue>({
  name: '',
  reordering: false,
  setReordering: () => {},
});

/** Holds one list's mode for the toggles inside; the caller keeps the state in `on` and `onChange`. */
export function ReorderMode({ name, on, onChange, children }: ReorderModeProps): ReactElement {
  return (
    <ReorderModeContext value={{ name, reordering: on, setReordering: onChange }}>
      {children}
    </ReorderModeContext>
  );
}

/** The mode's button: pressed while the mode is on, named "Reorder" and the list's name. */
export function ReorderToggle({ className, ref, onPress }: ReorderToggleProps): ReactElement {
  const { name, reordering, setReordering } = useContext(ReorderModeContext);
  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    const next = !reordering;
    // A Move button about to go would drop the focus to the page; a pointer press in Safari leaves it there.
    if (!next && document.activeElement?.closest('[data-reorder-move]'))
      event.currentTarget.focus();
    onPress?.(next);
    setReordering(next);
  };
  return (
    <ReorderButton
      ref={ref}
      name={name}
      className={cx('reorder-toggle', className)}
      pressed={reordering}
      onClick={toggle}
    />
  );
}
