import type { Session } from '@/lib/session';
import type { CitedReference } from '@/modules/ingredients';

export type BatchRead = (session: Session | null) => Promise<unknown[]>;

export type ReferenceRow = CitedReference['reference'];

export interface Seeded {
  id: string;
  workspaceId: string | null;
  updatedBy: string;
  updatedAt: Date;
  /** Its two forms: a coven holds one jar per form. */
  forms: [string, string];
}
