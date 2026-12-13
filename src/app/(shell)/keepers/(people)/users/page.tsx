import type { Metadata } from 'next';
import { pageTitle } from '@/lib/page-metadata';
import { SearchCutProvider } from '@/components/Field/search-cut';
import UserList from '@/components/UserList';
import { USER_MODAL_ORIGINS, userListHref } from '@/components/UserList/href';
import { ROLES } from '@/components/UserList/roles';
import type { UserModalOrigin } from '@/components/UserList/href';
import type { UserListEntry } from '@/components/UserList/types';
import { requireAdminSession } from '@/lib/request-session';
import { oneOf, single } from '@/lib/search-params';
import { getKeeperUsersPage } from '@/modules/identity';
import { pagerHrefs } from '@/lib/list-href';
import { readListPlace } from '@/app/(shell)/_admin/list-page';
import { cursorOf } from '@/lib/numbered-page';
import MissingNotice from '@/app/(shell)/_admin/missing-notice';
import { readPauseState } from '../pause-state';
import UserDialogHost from './user-dialog-host';
import { openedUserOf } from './opened-view';
import { userHeading } from './user-heading';
import type { AdminUsersPageProps, UsersSearchParams } from './types';

export const metadata: Metadata = pageTitle('Users');

// Everyone with an account, for a keeper to act on without being sent an id. A read of who has an
// account confers no workspace access, and the page offers no control over one
// (claude-docs/auth/admin-users.md, "The user list").
export default async function AdminUsersPage({ searchParams }: AdminUsersPageProps) {
  const session = await requireAdminSession();
  const params: UsersSearchParams = await searchParams;
  const { query, queryCut, after, before } = readListPlace(params);
  // A flag by presence: `?awaiting`, a native submit's `awaiting=`, or an
  // older link's `awaiting=1`.
  const awaitingApproval = params.awaiting !== undefined;
  const timedOut = params['timed-out'] !== undefined;
  const paused = params.paused !== undefined;
  const role = oneOf(ROLES, single(params.role));
  const here = { query, awaitingApproval, role, timedOut, paused };
  const userParam = single(params.user) || undefined;
  const from = oneOf(Object.keys(USER_MODAL_ORIGINS) as UserModalOrigin[], single(params.from));

  const [answer, adminChanges] = await Promise.all([
    getKeeperUsersPage(session, {
      query,
      awaitingApproval,
      role,
      timedOut,
      paused,
      after,
      before,
      user: userParam,
    }),
    readPauseState(session),
  ]);
  const { pageInfo, position, canImpersonate } = answer;
  const opened = answer.opened && openedUserOf(answer.opened);
  const users = answer.users.map((user): UserListEntry => ({
    ...user,
    openHref: userListHref(here, cursorOf({ after, before }), user.id),
    heading: userHeading(user),
  }));

  return (
    <>
      {userParam && !opened && <MissingNotice noun="user" />}
      <SearchCutProvider cut={queryCut}>
        <UserList
          users={users}
          query={query}
          awaitingApproval={awaitingApproval}
          role={role}
          timedOut={timedOut}
          paused={paused}
          canImpersonate={canImpersonate}
          position={position}
          {...pagerHrefs(pageInfo, (cursor) => userListHref(here, cursor))}
        />
      </SearchCutProvider>
      {/* Rendered whatever the address opens, so a press on a name opens it at
          once and the covens arrive in it. */}
      <UserDialogHost
        closeHref={
          userParam && from
            ? USER_MODAL_ORIGINS[from]
            : userListHref(here, cursorOf({ after, before }))
        }
        opened={opened}
        adminChanges={adminChanges}
      />
    </>
  );
}
