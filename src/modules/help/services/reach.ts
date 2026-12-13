import 'server-only';
import { Forbidden } from '@/lib/errors';
import type { Session } from '@/lib/session';
import { assertStaffHelpReader } from '@/modules/identity';
import type { HelpReach } from '../types';

/** The widest audience `session` may read: a keeper reads all three, a curator public and staff, anyone else, signed out too, public. An account held back for a second step reads as the role it holds. */
export function reachOf(session: Session | null): HelpReach {
  if (!session) return 'public';
  if (!passes(() => assertStaffHelpReader(session))) return 'public';
  return (session.awaitingSecondFactor ?? session.role) === 'admin' ? 'keeper' : 'staff';
}

/** Whether `assertion` holds: a refusal is a no, and any other error is still thrown. */
function passes(assertion: () => void): boolean {
  try {
    assertion();
    return true;
  } catch (error) {
    if (!(error instanceof Forbidden)) throw error;
    return false;
  }
}
