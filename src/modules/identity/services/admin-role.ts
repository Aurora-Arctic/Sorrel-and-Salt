import 'server-only';
import { withAudit } from '../../../db/repository';
import { sameAddress } from '../../../lib/primary-admin';
import { writeSiteRoleGrant } from './user-role';
import type { Session } from '../../../lib/session';
import type { PrimaryAdminOutcome, SignInProfile } from '../types';

// The primary keeper is promoted at sign-in or at first-party verification
// (claude-docs/design-decisions/auth.md, "The primary keeper";
// claude-docs/auth/admin-bootstrap.md, "Admin bootstrap and the self-created user").

/**
 * Google marks an address verified only for a domain its owner has proved, and Discord only for one it has mailed a code to.
 * Facebook never vouches; Microsoft's `common` tenant lets any Entra tenant mint the claim ("nOAuth"), so it is left out on purpose.
 */
const VOUCHING_PROVIDERS: ReadonlySet<string> = new Set(['google', 'discord']);

export async function promotePrimaryAdmin(
  session: Session,
  {
    accountEmail,
    profile,
    primaryAdminEmail,
  }: {
    accountEmail: string;
    profile: SignInProfile | undefined;
    primaryAdminEmail: string | undefined;
  },
): Promise<PrimaryAdminOutcome> {
  if (!primaryAdminEmail || !sameAddress(accountEmail, primaryAdminEmail)) return 'not-primary';
  if (holdsAdmin(session)) return 'already-admin';
  if (!profile) return 'no-profile';
  if (!VOUCHING_PROVIDERS.has(profile.providerId)) return 'provider-does-not-vouch';
  if (!profile.emailVerified) return 'unverified';
  // A linked provider whose own address has since moved vouches for that one, not this.
  if (!sameAddress(profile.email, accountEmail)) return 'profile-email-differs';

  await grantAdmin(session);
  return 'promoted';
}

/**
 * The caller must have checked that the link was honoured from a session holding the row, since that is what makes the mail vouch.
 */
export async function promotePrimaryAdminAtVerification(
  session: Session,
  {
    accountEmail,
    primaryAdminEmail,
  }: { accountEmail: string; primaryAdminEmail: string | undefined },
): Promise<Extract<PrimaryAdminOutcome, 'promoted' | 'already-admin' | 'not-primary'>> {
  if (!primaryAdminEmail || !sameAddress(accountEmail, primaryAdminEmail)) return 'not-primary';
  if (holdsAdmin(session)) return 'already-admin';

  await grantAdmin(session);
  return 'promoted';
}

// A held-back keeper is still a keeper, so it is not promoted again.
function holdsAdmin(session: Session): boolean {
  return session.role === 'admin' || session.awaitingSecondFactor === 'admin';
}

// A grant sets the creation flag in the same write, since the users CHECK refuses a keeper without it.
async function grantAdmin(session: Session): Promise<void> {
  await withAudit(session, (write) => writeSiteRoleGrant(write, session.userId, 'admin'), {
    via: 'bootstrap',
  });
}
