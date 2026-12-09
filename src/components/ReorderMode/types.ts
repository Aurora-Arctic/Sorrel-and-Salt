import type { ReactNode, Ref } from 'react';

export interface ReorderModeValue {
  /** The list's name; the toggle reads "Reorder <name>". */
  name: string;
  reordering: boolean;
  setReordering: (next: boolean) => void;
}

export interface ReorderModeProps {
  /** What the list is called, as in "Guides". */
  name: string;
  on: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
}

export interface ReorderToggleProps {
  className?: string;
  ref?: Ref<HTMLButtonElement>;
  /** Runs before the mode changes, with the state it changes to. */
  onPress?: (next: boolean) => void;
}
