import type { Session } from './session';
import { curates } from './site-roles';

/**
 * Whether the viewer may be told which accounts created and last edited a row. A compendium row's accounts are staff, and staff
 * ids are not public: the compendium is readable signed out, so only a curator or a keeper may read them. A coven's row names its
 * own members, whom any reader of the row may see.
 */
export function canSeeStampAccounts(session: Session | null, compendium: boolean): boolean {
  return session !== null && !session.emailUnverified && (!compendium || curates(session.role));
}
