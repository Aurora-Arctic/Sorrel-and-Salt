import type { Session } from './session';
import { curates } from './site-roles';

/**
 * Whether the viewer may be told which accounts created and last edited a row. Staff ids are not public: the compendium
 * is readable signed out, and only a curator or a keeper, who work with those accounts, may read them.
 */
export function canSeeStampAccounts(session: Session | null): boolean {
  return session !== null && !session.emailUnverified && curates(session.role);
}
