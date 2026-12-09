'use client';

import { createContext } from 'react';

/** A list's own `onMove` for the grip's Move buttons; `saysMove` means the list announces the move, so the grip stays quiet. */
export const SortableMoveContext = createContext<{
  onMove: (from: number, to: number) => void;
  saysMove: boolean;
} | null>(null);
