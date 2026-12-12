import { accountHoldsPasskey } from '@/modules/identity';
import type { Session, SessionAccount, UserRole } from './session';
import { toUserRole } from './session-role';

// The one place a `Session` is built, so no caller skips the second-factor gate (claude-docs/auth/two-factor.md, "Staff need a second step").

async function gatedRole(
  userId: string,
  role: UserRole,
  twoFactorEnabled: unknown,
): Promise<Pick<Session, 'role' | 'awaitingSecondFactor'>> {
  // Checked first, so only a gated account pays for the passkey query.
  if (role === 'user' || twoFactorEnabled === true) return { role };
  if (await accountHoldsPasskey(userId)) return { role };
  return { role: 'user', awaitingSecondFactor: role };
}

/** @throws {Error} for a role the column's enum does not hold. */
export async function sessionOfAccount(
  user: SessionAccount,
  impersonatedBy?: string | null,
): Promise<Session> {
  return {
    userId: user.id,
    ...(await gatedRole(user.id, toUserRole(user.role), user.twoFactorEnabled)),
    ...(user.emailVerified !== true && { emailUnverified: true as const }),
    ...(impersonatedBy && { impersonatedBy }),
  };
}

/** For a fixed account with no staff role, such as the signed-out sender. */
export function userSession(userId: string): Session {
  return { userId, role: 'user' };
}
