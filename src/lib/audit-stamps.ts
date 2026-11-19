import type { Session } from './session';

/**
 * Whether the viewer may be told which accounts created and last edited a row. Staff ids are not public: the compendium
 * is readable signed out, and an outsider must not learn which accounts hold staff rights.
 */
export function canSeeStampAccounts(session: Session | null): boolean {
  return session !== null && !session.emailUnverified;
}
