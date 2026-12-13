import 'server-only';
import { cache } from 'react';
import { answerOf } from '@/lib/errors';
import { keeperOpenedUserOf, keeperUserOf, sanctionPeople } from '@/lib/keeper-opened-user';
import type { SanctionRow } from '@/modules/identity';
import { isRowId } from '@/lib/validation';
import type { Session } from '@/lib/session';
import { membershipsOf } from '@/modules/coven';
import {
  holdsPasskey,
  isPrimaryAdmin,
  listedOnUserList,
  listUserAccessPauses,
  providersOf,
  usersForAdmin,
} from '@/modules/identity';
import type { KeeperNamedPerson } from '@/modules/identity';
import { readTimeoutsOf } from '../../support/reads';
import { openedUserOf } from './opened-view';
import type { OpenedUser } from './types';

const PAUSES_SHOWN = 25;

/**
 * The user `?user=` names, with their covens; none when the list does not show them (not live, or
 * the seed's bootstrap user). For the screens that open the Users modal over their own list: they read the pieces through
 * the services GraphQL ends at (rule 1; claude-docs/design-decisions/auth.md, "A site keeper sees which covens a user belongs to")
 * and `keeperOpenedUserOf` puts them together as the Users page's service does. Cached, so a second render in the request reads once.
 */
export const readOpenedUser = cache(
  async (session: Session, raw: string): Promise<OpenedUser | undefined> => {
    if (!isRowId(raw) || !listedOnUserList(raw)) return undefined;
    const id = raw;
    const [[found], [memberships], [providers], [passkey], timeouts] = await Promise.all([
      usersForAdmin(session, [id]),
      membershipsOf(session, [id]),
      providersOf(session, [id]),
      holdsPasskey(session, [id]),
      readTimeoutsOf(session, id),
    ]);
    // A keeper's batch answers every slot; a refusal here is the guard's bug.
    if (found instanceof Error) throw found;
    if (!found) return undefined;
    const primaryAdmin = isPrimaryAdmin(found);
    const mayPause = session.role === 'admin' && !primaryAdmin && id !== session.userId;
    const pauseRows = mayPause
      ? (await listUserAccessPauses(session, id, { limit: PAUSES_SHOWN, inverted: false })).map(
          ({ node }): SanctionRow => node,
        )
      : undefined;
    const ids = sanctionPeople(pauseRows ?? []);
    const named = new Map<string, KeeperNamedPerson>(
      (ids.length > 0 ? await usersForAdmin(session, ids) : []).flatMap((user) =>
        user && !(user instanceof Error)
          ? [[user.id, { id: user.id, name: user.name }] as const]
          : [],
      ),
    );
    const assembled = keeperOpenedUserOf({
      user: keeperUserOf(found, {
        providers: answerOf(providers),
        hasPasskey: answerOf(passkey),
        primaryAdmin,
      }),
      memberships: answerOf(memberships).map((row) => ({
        workspaceId: row.workspaceId,
        name: row.workspace.name,
        slug: row.workspace.slug,
        role: row.role,
        joinedAt: row.joinedAt,
      })),
      timeouts: [],
      pauses: pauseRows,
      named,
    });
    // The support page reads the time-outs already named, so they replace the empty slot.
    return openedUserOf({ ...assembled, timeouts });
  },
);
