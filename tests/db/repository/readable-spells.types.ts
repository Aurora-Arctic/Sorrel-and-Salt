import type { SpellVisibility } from '@/modules/grimoire';
import type { A } from '../../support/as-user';

export type User = typeof A;

export interface Cell {
  relationship: string;
  author: User;
  reader: User;
  readerWorkspace?: string;
  softDeleted?: boolean;
  readable: Record<SpellVisibility, boolean>;
}
