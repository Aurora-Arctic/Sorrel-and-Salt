import 'server-only';
import { SessionNotFresh } from '../../../lib/errors';
import type { Session } from '../../../lib/session';
import { assertEmailConfirmed } from './email-confirmed';
import { getMe } from './profile';
import type { PasswordSetter } from '../types';

// A first password for an account that signs in only through providers. Better Auth holds the password and
// hashes it, so the write is its own, through the setter, and outside `withAudit` as every write to its
// `accounts` table is (claude-docs/auth/passwords.md, "Setting a first password").

const STALE_SESSION =
  'Adding a password needs a recent sign-in. Sign out and sign in again, then set your password.';

/**
 * Bound to this request's cookie, so a caller can only name their own account.
 *
 * @throws {Forbidden} the address is unverified; checked before the setter is called.
 * @throws {SessionNotFresh} the session is older than Better Auth's `freshAge`; checked before the setter is called.
 * @throws {ValidationError} on `newPassword`, from the setter.
 */
export async function setPassword(
  session: Session,
  newPassword: string,
  setter: PasswordSetter,
): Promise<boolean> {
  const me = await getMe(session);
  assertEmailConfirmed(me);
  if (!(await setter.sessionIsFresh())) throw new SessionNotFresh(STALE_SESSION);
  await setter.set(newPassword);
  return true;
}
