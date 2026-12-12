import 'server-only';
import { findUserPage } from '../../../db/repository';
import type { Session } from '../../../lib/session';
import type { PageEntry, PageRequest } from '../../../lib/types';
import { trimmedOrUndefined } from '../../../lib/text';
import { assertSearchText } from '../../../lib/validation';
import { assertSiteAdmin } from './site-admin';
import type { UserRow } from '../types';

export const LIST_SUPPORT_ASSIGNEES_REFUSAL =
  'Only a site Keeper may list who a support request can be assigned to';

/**
 * The live keepers and curators with no standing site access pause, whose name holds the typed text.
 * @throws {Forbidden} the session's role is not `admin`.
 */
export async function listSupportAssignees(
  session: Session,
  filter: { query?: string },
  page: PageRequest,
): Promise<PageEntry<UserRow>[]> {
  const admin = assertSiteAdmin(session, LIST_SUPPORT_ASSIGNEES_REFUSAL);
  assertSearchText(filter.query);
  return findUserPage(
    admin,
    { roles: ['admin', 'curator'], unpaused: true, nameQuery: trimmedOrUndefined(filter.query) },
    page,
  );
}
