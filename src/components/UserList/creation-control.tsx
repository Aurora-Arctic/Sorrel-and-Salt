'use client';

import type { ReactElement } from 'react';
import { graphql } from '@/lib/graphql-document';
import { graphqlRequest } from '../../lib/graphql-client';
import { notDone } from '../../lib/graphql-failure';
import { ADMIN_CHANGES_PAUSED_REFUSAL } from '../../lib/primary-admin';
import ConfirmedAction from '../ConfirmedAction';
import LockedControl from './locked-control';
import { unverifiedWarning } from './warning';
import type { CreationControlProps } from './types';

export const CREATION_NOT_APPROVED = notDone('Coven creation', 'approved');
export const CREATION_NOT_REVOKED = notDone('Coven creation', 'revoked');

// The user modal's Approve or Revoke: lets a user with no invitation create a coven, or stops them, behind
// a confirmation with an optional ledger reason. A success re-reads the page. Approving an
// unverified address warns first and still approves.

const GrantWorkspaceCreationDocument = graphql(`
  mutation GrantWorkspaceCreation($userId: ID!, $note: String) {
    grantWorkspaceCreation(userId: $userId, note: $note) {
      id
      canCreateWorkspace
    }
  }
`);

const RevokeWorkspaceCreationDocument = graphql(`
  mutation RevokeWorkspaceCreation($userId: ID!, $note: String) {
    revokeWorkspaceCreation(userId: $userId, note: $note) {
      id
      canCreateWorkspace
    }
  }
`);

const CreationControl = ({
  userId,
  name,
  emailVerified,
  paused = false,
  action,
  inModal = false,
}: CreationControlProps): ReactElement =>
  paused ? (
    <LockedControl
      label={action === 'approve' ? 'Approve' : 'Revoke'}
      accessibleName={action === 'approve' ? `Approve ${name}` : `Revoke approval for ${name}`}
      className="btn btn--quiet btn--small"
      reason={ADMIN_CHANGES_PAUSED_REFUSAL}
    />
  ) : action === 'approve' ? (
    <ConfirmedAction
      label="Approve"
      accessibleName={`Approve ${name}`}
      openClass="btn btn--quiet btn--small"
      title="Approve Coven Creation"
      question={
        <>
          Let <strong>{name}</strong> create covens?
        </>
      }
      // Revoke vouches for no one, so it carries none.
      warning={emailVerified ? undefined : unverifiedWarning('Approving')}
      busy="Approving"
      confirmClass="btn btn--solid"
      withNote
      announcement={`${name} may now create covens.`}
      inModal={inModal}
      refusalInModal="callout"
      send={(note) => graphqlRequest(GrantWorkspaceCreationDocument, { userId, note })}
      fallback={CREATION_NOT_APPROVED}
    />
  ) : (
    <ConfirmedAction
      label="Revoke"
      accessibleName={`Revoke approval for ${name}`}
      openClass="btn btn--quiet btn--small"
      title="Revoke Coven Creation"
      question={
        <>
          Stop <strong>{name}</strong> from creating covens? Covens they own stay theirs.
        </>
      }
      busy="Revoking"
      confirmClass="btn btn--destructive"
      withNote
      announcement={`${name} may no longer create covens.`}
      inModal={inModal}
      refusalInModal="callout"
      send={(note) => graphqlRequest(RevokeWorkspaceCreationDocument, { userId, note })}
      fallback={CREATION_NOT_REVOKED}
    />
  );

export default CreationControl;
