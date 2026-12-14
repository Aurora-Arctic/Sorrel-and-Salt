import type { ReactElement, ReactNode } from 'react';
import { agreedVersionOfColumns, formatAgreementVersion } from '../../lib/agreement-version';
import { CheckIcon, CrossIcon } from '../IconTip/icons';
import Day from '../Day';
import CreationControl from '../UserList/creation-control';
import { hasSignInMarks, Mark, SignInMarks } from '../UserList/marks';
import PrimaryAdminMark from '../UserList/primary-admin-mark';
import RoleControl from '../UserList/role-control';
import { roleLabel } from '../UserList/roles';
import TimeoutPanel from '../SupportRequests/timeout-panel';
import AccessPausePanel from './access-pause-panel';
import ImpersonateAction from './impersonate-action';
import { workspaceRoleLabel, workspaceRoleRank } from '../MemberList/roles';
import type { UserCoven, UserDetailProps } from './types';

const ACCOUNT_TITLE = 'Account';
const COVENS_TITLE = 'Covens';

// The body of the modal over `/keepers/users` on a user: the table's facts read-only, their covens
// and the action to act as them (claude-docs/components/user-detail.md). Laid out as the ingredient
// modal is, in hairline-parted sections; render-only.

/**
 * Stewards, then practitioners, then observers, each by coven name. Sorted here because
 * the service's order is unspecified; the list is bounded by the user's own
 * memberships, so sorting it all costs nothing.
 */
const ordered = (memberships: readonly UserCoven[]): UserCoven[] =>
  [...memberships].sort(
    (a, b) => workspaceRoleRank(a.role) - workspaceRoleRank(b.role) || a.name.localeCompare(b.name),
  );

/**
 * A yes-or-no as its word, then the table's mark after it, a green check or a red cross: the
 * table's column heading says what the mark means, and here nothing else would.
 */
const Answer = ({ value, children }: { value: boolean; children: ReactNode }): ReactElement => (
  <span className="user-detail__answer">
    {children}
    <span className={`user-list__mark user-list__mark--${value ? 'yes' : 'no'}`}>
      {value ? <CheckIcon /> : <CrossIcon />}
    </span>
  </span>
);

const UserDetail = ({
  user,
  memberships,
  timeouts,
  pauses,
  canImpersonate = false,
  stagingHref,
  changesPaused = false,
}: UserDetailProps): ReactElement => (
  <div className="user-detail">
    {/* One level below the modal's own title, an h2. */}
    <section aria-label={ACCOUNT_TITLE} className="user-detail__section">
      <h3 id="user-detail-account" className="user-detail__title">
        {ACCOUNT_TITLE}
      </h3>
      {/* The address is the heading's, under the name, so it is not repeated. */}
      <dl className="user-detail__facts">
        <div>
          <dt>Email</dt>
          <dd>
            <Answer value={user.emailVerified}>
              {user.emailVerified ? 'Verified' : 'Unverified'}
            </Answer>
          </dd>
        </div>
        <div>
          <dt>Role</dt>
          <dd className="user-detail__value">
            <span className="user-detail__role">
              {user.role !== 'user' ? (
                <strong>{roleLabel(user.role)}</strong>
              ) : (
                roleLabel(user.role)
              )}
              {user.primaryAdmin && <PrimaryAdminMark />}
            </span>
            {/* Keyed by the role, as on the row: the refresh after a change
                mounts a fresh control offering the others. */}
            <RoleControl
              key={user.role}
              userId={user.id}
              name={user.name}
              emailVerified={user.emailVerified}
              primaryAdmin={user.primaryAdmin}
              paused={changesPaused}
              role={user.role}
              inModal
            />
          </dd>
        </div>
        <div>
          <dt>Coven Creation</dt>
          <dd className="user-detail__value">
            <Answer value={user.canCreateWorkspace}>
              {user.canCreateWorkspace ? 'Yes' : 'No'}
            </Answer>
            {/* None for a keeper or a curator, whom the users CHECK holds to the flag. */}
            {user.role === 'user' && (
              <CreationControl
                key={user.canCreateWorkspace ? 'revoke' : 'approve'}
                userId={user.id}
                name={user.name}
                emailVerified={user.emailVerified}
                paused={changesPaused}
                action={user.canCreateWorkspace ? 'revoke' : 'approve'}
                inModal
              />
            )}
          </dd>
        </div>
        <div>
          <dt>Sign-In Methods</dt>
          <dd>
            {hasSignInMarks(user) ? (
              <SignInMarks providers={user.providers} hasPasskey={user.hasPasskey} />
            ) : (
              'None'
            )}
          </dd>
        </div>
        <div>
          <dt>Terms</dt>
          <dd>
            {user.agreedTermsVersion === null ? (
              <Mark value={false} label="Not agreed" />
            ) : (
              `Version ${formatAgreementVersion(agreedVersionOfColumns(user))}`
            )}
          </dd>
        </div>
        <div>
          <dt>Signed Up</dt>
          <dd>
            <Day at={user.createdAt} long />
          </dd>
        </div>
      </dl>
    </section>
    <section aria-label={COVENS_TITLE} className="user-detail__section">
      <h3 id="user-detail-covens" className="user-detail__title">
        {COVENS_TITLE}
      </h3>
      {memberships.length === 0 ? (
        <p className="user-detail__none">This user does not belong to any coven yet.</p>
      ) : (
        <ul className="user-detail__covens" aria-label={COVENS_TITLE}>
          {ordered(memberships).map((coven) => (
            <li key={coven.workspaceId}>
              {/* Text, never a link: a keeper is no member of these covens,
                  so `/coven/[slug]` would answer them 404. */}
              <span className="user-detail__coven-name">{coven.name}</span>
              <span className="user-detail__coven-meta">
                <span>{workspaceRoleLabel(coven.role)}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Joined <Day at={coven.joinedAt} long />
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
    {timeouts && (
      <section aria-label="Support Time-Out" className="user-detail__section">
        <TimeoutPanel target={{ userId: user.id }} name={user.name} timeouts={timeouts} />
      </section>
    )}
    {pauses && (
      <section aria-label="Site Access" className="user-detail__section">
        <AccessPausePanel userId={user.id} name={user.name} pauses={pauses} />
      </section>
    )}
    {stagingHref && (
      <div className="user-detail__actions">
        <a className="btn btn--quiet" href={stagingHref}>
          Open on Staging
        </a>
      </div>
    )}
    {/* Not on an admin: the endpoint refuses one. */}
    {canImpersonate && user.role !== 'admin' && <ImpersonateAction user={user} />}
  </div>
);

export default UserDetail;
