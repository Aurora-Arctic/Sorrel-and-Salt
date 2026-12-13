'use client';

import type { ReactElement } from 'react';
import { graphql } from '@/lib/graphql-document';
import { graphqlRequest } from '../../lib/graphql-client';
import { notDone } from '../../lib/graphql-failure';
import ConfirmedAction from '../ConfirmedAction';
import type { AcceptControlProps } from './types';

export const INVITATION_NOT_DECLINED = notDone('The invitation', 'declined');

// A received invitation's Decline: it asks first, then sends `declineInvitationById`; the page and
// the shell are read again and the status region says so. A refusal shows in a callout
// (claude-docs/components/received-invitations.md).

const DeclineInvitationByIdDocument = graphql(`
  mutation DeclineInvitationById($id: ID!) {
    declineInvitationById(id: $id) {
      id
      declinedAt
    }
  }
`);

const DeclineControl = ({ invitation: { id, covenName } }: AcceptControlProps): ReactElement => (
  <ConfirmedAction
    label="Decline"
    accessibleName={`Decline the invitation to ${covenName}`}
    openClass="btn btn--destructive btn--small"
    title="Decline Invitation"
    question={
      <>
        Decline the invitation to <strong>{covenName}</strong>? Its Stewards will see that you
        declined, and its link will stop working.
      </>
    }
    busy="Declining"
    confirmClass="btn btn--destructive"
    announcement={`The invitation to ${covenName} is declined.`}
    fallback={INVITATION_NOT_DECLINED}
    send={() => graphqlRequest(DeclineInvitationByIdDocument, { id })}
  />
);

export default DeclineControl;
