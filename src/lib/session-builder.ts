import type { Session, SessionAccount } from './session';
import { toUserRole } from './session-role';

// The one place a `Session` is built; a guard test fails a second.

/** @throws {Error} for a role the column's enum does not hold. */
export async function sessionOfAccount(
  user: SessionAccount,
  impersonatedBy?: string | null,
): Promise<Session> {
  return {
    userId: user.id,
    role: toUserRole(user.role),
    ...(user.emailVerified !== true && { emailUnverified: true as const }),
    ...(impersonatedBy && { impersonatedBy }),
  };
}

/** For a fixed account with no staff role, such as the signed-out sender. */
export function userSession(userId: string): Session {
  return { userId, role: 'user' };
}
