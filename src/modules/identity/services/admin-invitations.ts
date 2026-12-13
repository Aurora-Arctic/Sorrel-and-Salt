import 'server-only';
import {
  findPendingSiteInvitationCount,
  findPendingSiteInvitationPage,
  findUserByEmail,
  withAudit,
} from '../../../db/repository';
import type {
  InvitableSiteRole,
  InvitationRow,
  SiteInvitationRow,
  SiteInvitationFilter,
} from '../../../db/repository';
import { NotFound, RateLimited, ValidationError, fieldRefusal } from '../../../lib/errors';
import { SIGNED_OUT_SENDER_ID } from '../../../lib/support-sender';
import { clientCountKey } from '../../../lib/send-count-key';
import { newToken } from '../../../lib/invitation-token';
import { trimmedOrUndefined } from '../../../lib/text';
import type { Session } from '../../../lib/session';
import { outranks } from '../../../lib/site-roles';
import type { Cursor, PageCount, PageEntry, PageRequest } from '../../../lib/types';
import { normaliseEmail, validateEmailAddress } from './email';
import { assertSiteAdmin } from './site-admin';
import { ROLE_NOUNS } from './user-role';
import { adminDeclaration } from './admin-changes';
import { assertAdminChangesOpen } from './admin-role-pause';
import type { AdminInvitationFilter, InvitationSender } from '../types';

// Accepting is invitation-acceptance.ts's (claude-docs/auth/admin-users.md, "Inviting a keeper").

/** Each invitation sends one mail from the site's address. */
export const ADMIN_INVITATION_LIMIT = 20;
export const ADMIN_INVITATION_WINDOW_SECONDS = 60 * 60;

const REFUSAL = 'Only a site Keeper may invite or withdraw a Keeper invitation';

/**
 * Stored as its hash alone (claude-docs/auth/admin-users.md, "Inviting a keeper").
 *
 * @throws {Forbidden} the session's role is not `admin`, or keeper changes are paused and the caller is not the primary keeper.
 * @throws {RateLimited} the keeper has sent `ADMIN_INVITATION_LIMIT` invitations in the window; nothing is written or mailed.
 * @throws {ValidationError} on `email`: malformed, unmailable, or a live account's that holds `siteRole` or above, or for `user` may already create a coven.
 */
export async function createAdminInvitation(
  session: Session,
  input: string,
  siteRole: InvitableSiteRole,
  note: string | undefined,
  sender: InvitationSender,
): Promise<InvitationRow> {
  const admin = await assertAdminChangesOpen(session, REFUSAL);
  const email = normaliseEmail(input);
  const issue = validateEmailAddress(email);
  if (issue) throw new ValidationError([issue]);
  const holder = await findUserByEmail(email);
  if (holder && siteRole === 'user' && holder.canCreateWorkspace) {
    throw fieldRefusal('email', 'That address can already create a coven');
  }
  if (holder && siteRole !== 'user' && !outranks(siteRole, holder.role)) {
    throw fieldRefusal('email', `That address belongs to ${ROLE_NOUNS[holder.role]} already`);
  }

  // The count table is support's, reached through the repository's writer, as identity may not import support. It is stamped
  // as the signed-out stand-in, as every count is, so a count row never holds a keeper's account.
  const sent = await withAudit({ userId: SIGNED_OUT_SENDER_ID }, (write) =>
    write.countClientRequest(
      clientCountKey(`keeper-invitation|${session.userId}`),
      new Date(),
      ADMIN_INVITATION_WINDOW_SECONDS,
    ),
  );
  if (sent > ADMIN_INVITATION_LIMIT) throw new RateLimited(ADMIN_INVITATION_WINDOW_SECONDS);

  // The waiting site-tier invitation to this address is withdrawn in the same write. The token stored here is never told
  // to anyone: the mail's step replaces it with the one it mails.
  const [row] = await withAudit(session, async (write) => {
    await write.revokePendingInvitationsTo(admin, email);
    return write.insertInvitation(admin, {
      email,
      token: newToken(),
      siteRole,
      note: adminDeclaration(note).note ?? null,
    });
  });
  // After the commit, so the job's step finds the row.
  await sender.invitation(row.id);
  return row;
}

/**
 * @throws {Forbidden} as `createAdminInvitation` does.
 * @throws {NotFound} no pending site-tier invitation has this id.
 */
export async function revokeAdminInvitation(session: Session, id: string): Promise<InvitationRow> {
  const admin = await assertAdminChangesOpen(session, REFUSAL);
  const [row] = await withAudit(session, (write) => write.revokeInvitation(admin, id));
  if (!row) throw new NotFound('No pending admin invitation has this id');
  return row;
}

const EXPIRING_SOON_HOURS = 24;

const LIST_REFUSAL = 'Only a site Keeper may see Keeper invitations';

/**
 * Open to every keeper, paused or not, as the list is where an invitation is seen.
 *
 * @throws {Forbidden} the session's role is not `admin`.
 */
export async function listPendingAdminInvitations(
  session: Session,
  filter: AdminInvitationFilter,
  page: PageRequest,
): Promise<PageEntry<SiteInvitationRow>[]> {
  const admin = assertSiteAdmin(session, LIST_REFUSAL);
  return findPendingSiteInvitationPage(admin, siteFilter(filter), page);
}

/**
 * @throws {Forbidden} the session's role is not `admin`.
 */
export async function countPendingAdminInvitations(
  session: Session,
  filter: AdminInvitationFilter,
  start: Cursor | undefined,
): Promise<PageCount> {
  const admin = assertSiteAdmin(session, LIST_REFUSAL);
  return findPendingSiteInvitationCount(admin, siteFilter(filter), start);
}

function siteFilter({ email, expiringSoon }: AdminInvitationFilter): SiteInvitationFilter {
  return {
    email: trimmedOrUndefined(email),
    expiresWithinHours: expiringSoon ? EXPIRING_SOON_HOURS : undefined,
  };
}
