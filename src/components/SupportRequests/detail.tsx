'use client';

import type { ReactElement } from 'react';
import { graphql } from '@/lib/graphql-document';
import { notDone } from '../../lib/graphql-failure';
import { graphqlRequest } from '../../lib/graphql-client';
import { useAnnounce } from '../ClickFeedback/status-region';
import ConfirmedAction from '../ConfirmedAction';
import { SwitchField } from '../Field';
import LocalTime from '../LocalTime';
import Notice from '../Notice';
import AssigneePicker from './assignee-picker';
import IssuePanel from './issue-panel';
import ReplyForm from './reply-form';
import TimeoutPanel from './timeout-panel';
import { stands } from '../UserDetail/access-pause-parts';
import type { SupportDetailProps, SupportTimeoutEntry } from './types';
import { AnnounceContext, useSupportAction } from './use-support-action';
import { DELETED_ACCOUNT, senderLabel } from './labels';
import SenderName from './sender-name';
import SupportFacts from './facts';
import SupportThread from './thread';

export const REQUEST_NOT_RESOLVED = notDone('The request', 'resolved');
export const REQUEST_NOT_ASSIGNED = notDone('The request', 'assigned');
export const REQUEST_VISIBILITY_NOT_CHANGED = notDone("The request's visibility", 'changed');

const AssignDocument = graphql(`
  mutation AssignSupportRequest($id: ID!, $assigneeId: ID) {
    assignSupportRequest(id: $id, assigneeId: $assigneeId) {
      id
    }
  }
`);

const CuratorVisibleDocument = graphql(`
  mutation SetSupportRequestCuratorVisible($id: ID!, $visible: Boolean!) {
    setSupportRequestCuratorVisible(id: $id, visible: $visible) {
      id
    }
  }
`);

const ResolveDocument = graphql(`
  mutation ResolveSupportRequest($id: ID!) {
    resolveSupportRequest(id: $id) {
      id
    }
  }
`);

const DetailBody = ({ request, viewer, userHref }: SupportDetailProps): ReactElement => {
  const isAdmin = viewer.role === 'admin';
  // An anonymised request is refused every change, so a keeper sees it as a curator does: the issue read-only, no settings.
  const edits = isAdmin && !request.anonymised;
  const answers = isAdmin || request.assignee?.id === viewer.id;
  const open = request.status === 'open';
  const assign = useSupportAction();
  const visible = useSupportAction();
  const failure = assign.failure.alert ?? visible.failure.alert;

  return (
    <div className={edits ? 'support-detail' : 'support-detail support-detail--single'}>
      <div className="support-detail__main">
        <SupportFacts
          createdAt={request.createdAt}
          path={request.path}
          errorCode={request.errorCode}
          errorReference={request.errorReference}
          errorDetail={request.errorDetail}
          lead={
            !request.anonymised && (
              <div className="support-detail__fact--wide">
                <dt>From</dt>
                <dd>
                  {request.sender ? (
                    <>
                      <SenderName
                        sender={request.sender}
                        signedOut={request.signedOut}
                        userHref={userHref}
                      />
                      {request.sender.email && (
                        <>
                          {' '}
                          <span className="support-detail__muted">{request.sender.email}</span>
                        </>
                      )}
                    </>
                  ) : (
                    DELETED_ACCOUNT
                  )}
                </dd>
              </div>
            )
          }
          afterSent={
            request.resolvedBy &&
            request.resolvedAt && (
              <div>
                <dt>Resolved</dt>
                <dd>
                  by{' '}
                  {request.resolvedBy.id === request.sender?.id
                    ? 'the sender'
                    : request.resolvedBy.name}{' '}
                  at <LocalTime at={request.resolvedAt} long />
                </dd>
              </div>
            )
          }
        />

        {failure && <Notice kind="error">{failure}</Notice>}

        {(edits || request.issueUrl) && (
          <IssuePanel key={request.issueUrl ?? ''} request={request} canEdit={edits} />
        )}

        <SupportThread
          entries={[
            ...(request.anonymised
              ? []
              : [
                  {
                    id: request.id,
                    name: senderLabel(request),
                    tag: 'Sender',
                    at: request.createdAt,
                    body: request.message,
                  },
                ]),
            ...request.replies
              .filter((reply) => !(request.anonymised && reply.fromSender))
              .map((reply) => ({
                id: reply.id,
                name: reply.author?.name ?? DELETED_ACCOUNT,
                tag: reply.fromSender ? 'Sender' : 'Staff',
                internal: !reply.fromSender && reply.internal,
                at: reply.createdAt,
                body: reply.body,
              })),
          ]}
        />

        {request.anonymised ? (
          <Notice kind="caution" quiet className="support-detail__anonymised">
            This request is anonymised. It takes no notes or replies, and its settings cannot be
            changed.
          </Notice>
        ) : (
          <ReplyForm
            noteOnly={!answers}
            requestId={request.id}
            canWait={open && answers}
            senderTimedOut={standingTimeout(request.timeouts)}
            resolve={
              open &&
              answers && (
                <ConfirmedAction
                  label="Resolve"
                  accessibleName="Resolve"
                  openClass="btn btn--quiet"
                  title="Resolve This Request?"
                  question="The sender sees it as resolved on their support page, and can reopen it by replying. It closes by itself after seven days without a reply."
                  busy="Resolving"
                  confirmClass="btn btn--solid"
                  announcement="Request resolved."
                  inModal
                  fallback={REQUEST_NOT_RESOLVED}
                  send={() => graphqlRequest(ResolveDocument, { id: request.id })}
                />
              )
            }
          />
        )}
      </div>

      {edits && (
        <aside className="support-detail__side" aria-label="Request Settings">
          <AssigneePicker
            current={request.assignee}
            busy={assign.busy}
            onPick={(assigneeId) =>
              void assign.run(
                () => graphqlRequest(AssignDocument, { id: request.id, assigneeId }),
                assigneeId ? 'Request assigned.' : 'Request unassigned.',
                REQUEST_NOT_ASSIGNED,
              )
            }
          />
          <SwitchField
            label="Shared With Curators"
            name="curatorVisible"
            value="1"
            checked={request.curatorVisible}
            busy={visible.busy}
            hint="Any Curator can read it, not only the assignee."
            onChange={(checked) =>
              void visible.run(
                () => graphqlRequest(CuratorVisibleDocument, { id: request.id, visible: checked }),
                checked
                  ? 'Request shared with Curators.'
                  : 'Request no longer shared with Curators.',
                REQUEST_VISIBILITY_NOT_CHANGED,
              )
            }
          />
          {/* A signed-out request is sent by a stand-in account, which cannot be timed out, so the time-out names the request and the server keys it by the address. */}
          {request.sender && !request.signedOut && (
            <TimeoutPanel
              target={{ userId: request.sender.id }}
              name={request.sender.name}
              timeouts={request.timeouts}
              earlierHref={userHref?.(request.sender.id)}
            />
          )}
          {request.signedOut && request.sender?.email && (
            <TimeoutPanel
              target={{ requestId: request.id }}
              name={request.sender.email}
              timeouts={request.timeouts}
            />
          )}
        </aside>
      )}
    </div>
  );
};

const standingTimeout = (timeouts: SupportTimeoutEntry[]): SupportTimeoutEntry | undefined =>
  timeouts.find((timeout) => stands(timeout, Date.now()));

const SupportDetail = (props: SupportDetailProps): ReactElement => {
  const announce = useAnnounce();
  return (
    <AnnounceContext value={announce}>
      <DetailBody {...props} />
    </AnnounceContext>
  );
};

export default SupportDetail;
