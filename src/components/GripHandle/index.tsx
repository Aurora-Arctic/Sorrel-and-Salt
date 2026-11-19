'use client';

import { type ReactElement, useContext } from 'react';
import { SortableMoveContext } from '@/lib/sortable/move';
import { useAnnounce } from '../ClickFeedback/status-region';
import { GripIcon } from '../Combobox/icons';
import { ChevronIcon } from '../IconTip/icons';
import type { GripHandleProps } from './types';
import './index.scss';

// The controls a sortable item is moved by: the grip, for pointer and keyboard drag from dnd-kit's listeners and the sort
// list's keys from src/lib/sortable, and after it Move Up and Move Down, single presses for a person who cannot drag,
// always in the Tab order and shown while the pointer is over the row or the focus is inside it
// (claude-docs/components/grip-handle.md).

/** The class a sortable row carries, so its Move buttons show while the pointer is over it or the focus is inside it. */
export const SORTABLE_ROW = 'sortable-row';

export default function GripHandle({
  sortable,
  name,
  className,
  describedBy,
  disabled,
  onFocus,
  onBlur,
  children,
}: GripHandleProps): ReactElement {
  const { setActivatorNodeRef, listeners, attributes, index, items } = sortable;
  const moving = useContext(SortableMoveContext);
  const announce = useAnnounce();
  // The button's own role stands; dnd-kit's would make it a second one. Its instructions follow `describedBy`.
  const { role: _role, 'aria-describedby': instructions, ...rest } = attributes;

  const unavailable = (by: -1 | 1) => disabled || index + by < 0 || index + by >= items.length;
  const press = (by: -1 | 1) => {
    if (!moving || unavailable(by)) return;
    moving.onMove(index, index + by);
    if (!moving.saysMove)
      announce(`${name} moved to position ${index + by + 1} of ${items.length}.`);
  };
  // aria-disabled, not disabled: a disabled button drops the focus a press at the end of the list had.
  const mover = (by: -1 | 1, label: string) => (
    <button
      type="button"
      className="grip-handle__move"
      data-reorder-move
      aria-label={`${label} ${name}`}
      aria-disabled={unavailable(by) || undefined}
      onClick={() => press(by)}
    >
      <ChevronIcon className={by < 0 ? 'grip-handle__up' : 'grip-handle__down'} />
    </button>
  );

  return (
    <span className="grip-handle">
      <button
        type="button"
        ref={setActivatorNodeRef}
        className={className}
        {...rest}
        {...listeners}
        disabled={disabled}
        aria-label={`Move ${name}`}
        aria-describedby={[describedBy, instructions].filter(Boolean).join(' ') || undefined}
        onFocus={onFocus}
        onBlur={onBlur}
        // Safari does not focus a button it taps, and the focus inside the row is what shows its Move buttons on touch.
        onClick={(event) => event.currentTarget.focus()}
      >
        <GripIcon />
        {children}
      </button>
      {moving && (
        <span className="grip-handle__stepper">
          {mover(-1, 'Move Up')}
          {mover(1, 'Move Down')}
        </span>
      )}
    </span>
  );
}
