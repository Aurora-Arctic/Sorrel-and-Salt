import type { AuditWriter, IngredientFacets } from '@/db/repository';
import type { Membership } from '@/modules/coven';
import type { A } from '../../support/as-user';
import type { listCompendium } from '@/modules/ingredients';
import type { PageCount } from '@/lib/types';

/** Every page of a filter, followed to the end: the ids in order, and the count each page read. */
export interface Walk {
  ids: string[];
  counts: PageCount[];
}

/** What an invitation test varies beside the role and the default address and token. */
export interface InvitationOverrides {
  email?: string;
  token?: string;
  expiresAt?: Date;
  note?: string;
}

export type Stamps = {
  accepted_at?: Date | null;
  accepted_by?: string | null;
  revoked_at?: Date | null;
  declined_at?: Date | null;
  expires_at?: Date;
  deleted_at?: Date | null;
};

export type User = typeof A;

export type Kind = keyof IngredientFacets;

export type ListFilter = Parameters<typeof listCompendium>[0];

/** One of the by-id spell writers, called inside a `withAudit` transaction with the proof and the spell id. */
export type SpellWrite = (
  write: AuditWriter,
  membership: Membership,
  id: string,
) => Promise<unknown[]>;
