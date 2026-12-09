import 'server-only';
import {
  findCovenNamesFor,
  findMembershipsOfUsers,
  findStandingSupportTimeoutsFor,
  findSupportTimeoutsFor,
} from '../../../db/repository';
import { impersonationEnabled } from '../../../lib/impersonation';
import { keeperOpenedUserOf, keeperUserOf, sanctionPeople } from '../../../lib/keeper-opened-user';
import { readNumberedPage } from '../../../lib/numbered-page';
import type { Session } from '../../../lib/session';
import { isRowId } from '../../../lib/validation';
import { listUserAccessPauses, standingAccessPausesOf } from './access-pause';
import { isPrimaryAdmin } from './primary-admin';
import { listedOnUserList, usersForAdmin } from './privilege-changes';
import { assertSiteAdmin } from './site-admin';
import { LIST_USERS_REFUSAL, countUsers, holdsPasskey, listUsers, providersOf } from './user-list';
import type {
  KeeperNamedPerson,
  KeeperOpenedUser,
  KeeperUsersPage,
  KeeperUsersQuery,
  SanctionRow,
} from '../types';

const PAUSES_SHOWN = 25;
const OPEN_USER_REFUSAL = 'Only a site Keeper may open a user';

/** A time-out's end for sorting, with no end date as the latest of all. */
const endsAt = (until: Date | null): number => until?.getTime() ?? Number.POSITIVE_INFINITY;

/** A keeper's batch answers every slot; a refusal there is the guard's bug. */
function answered<T>(slot: T | Error | undefined): T {
  if (slot instanceof Error) throw slot;
  return slot as T;
}

/**
 * The user the id names, with their covens, time-outs and pauses; none for an id that is not one, the seed's bootstrap user or
 * a user no live row holds. Shared by the Users page and the pages that open the same modal.
 *
 * @throws {Forbidden} the session's role is not `admin`.
 */
export async function getKeeperOpenedUser(
  session: Session,
  raw: string,
): Promise<KeeperOpenedUser | undefined> {
  const admin = assertSiteAdmin(session, OPEN_USER_REFUSAL);
  if (!isRowId(raw) || !listedOnUserList(raw)) return undefined;
  const [found] = await usersForAdmin(session, [raw]);
  if (found instanceof Error) throw found;
  if (!found) return undefined;
  const primaryAdmin = isPrimaryAdmin(found);
  const mayPause = !primaryAdmin && raw !== session.userId;
  const [[providers], [passkey], seats, timeoutRows, pauseRows] = await Promise.all([
    providersOf(session, [raw]),
    holdsPasskey(session, [raw]),
    findMembershipsOfUsers([raw]),
    findSupportTimeoutsFor([raw]),
    mayPause
      ? listUserAccessPauses(session, raw, { limit: PAUSES_SHOWN, inverted: false })
      : undefined,
  ]);
  const covens = new Map(
    (await findCovenNamesFor(admin, [...new Set(seats.map((seat) => seat.workspaceId))])).map(
      (coven) => [coven.id, coven] as const,
    ),
  );
  const timeouts = [...timeoutRows]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map((row): SanctionRow & { note: string } => ({
      id: row.id,
      until: row.until,
      note: row.note,
      createdAt: row.createdAt,
      liftedAt: row.liftedAt,
      createdBy: row.createdBy,
      liftedBy: row.liftedAt ? row.updatedBy : null,
    }));
  const pauses = pauseRows?.map(({ node }): SanctionRow => ({
    id: node.id,
    until: node.until,
    note: node.note,
    createdAt: node.createdAt,
    liftedAt: node.liftedAt,
    createdBy: node.createdBy,
    liftedBy: node.liftedBy,
  }));
  const ids = sanctionPeople([...timeouts, ...(pauses ?? [])]);
  const named = new Map<string, KeeperNamedPerson>(
    (ids.length > 0 ? await usersForAdmin(session, ids) : []).flatMap((user) =>
      user && !(user instanceof Error)
        ? [[user.id, { id: user.id, name: user.name }] as const]
        : [],
    ),
  );
  return keeperOpenedUserOf({
    user: keeperUserOf(found, {
      providers: answered(providers),
      hasPasskey: answered(passkey),
      primaryAdmin,
    }),
    memberships: seats.flatMap((seat) => {
      const coven = covens.get(seat.workspaceId);
      return coven
        ? [
            {
              workspaceId: seat.workspaceId,
              name: coven.name,
              slug: coven.slug,
              role: seat.role,
              joinedAt: seat.joinedAt,
            },
          ]
        : [];
    }),
    timeouts,
    pauses,
    named,
  });
}

/**
 * One page of the user list, each row with its logins, passkey, standing time-out and pause, its count and position, and the
 * user `?user=` names, all as one keeper reads them.
 *
 * @throws {Forbidden} the session's role is not `admin`.
 */
export async function getKeeperUsersPage(
  session: Session,
  ask: KeeperUsersQuery,
): Promise<KeeperUsersPage> {
  const admin = assertSiteAdmin(session, LIST_USERS_REFUSAL);
  const filter = {
    query: ask.query || undefined,
    awaitingApproval: ask.awaitingApproval,
    role: ask.role,
    timedOut: ask.timedOut || undefined,
    paused: ask.paused || undefined,
  };
  const [page, opened] = await Promise.all([
    readNumberedPage(
      { after: ask.after, before: ask.before },
      (request) => listUsers(session, filter, request),
      (start) => countUsers(session, filter, start),
    ),
    ask.user ? getKeeperOpenedUser(session, ask.user) : undefined,
  ]);
  const ids = page.edges.map((edge) => edge.node.id);
  const [providers, passkeys, timeoutRows, pauses] = await Promise.all([
    providersOf(session, ids),
    holdsPasskey(session, ids),
    findStandingSupportTimeoutsFor(admin, ids),
    standingAccessPausesOf(session, ids),
  ]);
  const users = page.edges.map(({ node }, index) => {
    const timeout = timeoutRows
      .filter((row) => row.userId === node.id)
      .sort((a, b) => endsAt(b.until) - endsAt(a.until))[0];
    return {
      ...keeperUserOf(node, {
        providers: answered(providers[index]),
        hasPasskey: answered(passkeys[index]),
        primaryAdmin: isPrimaryAdmin(node),
      }),
      supportTimeout: timeout ? { until: timeout.until } : undefined,
      accessPause: pauses[index] ? { until: pauses[index].until } : undefined,
    };
  });
  return {
    users,
    pageInfo: page.pageInfo,
    position: page.position,
    totalCount: page.totalCount,
    canImpersonate: impersonationEnabled(),
    opened,
  };
}
