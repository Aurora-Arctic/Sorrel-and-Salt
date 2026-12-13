'use client';

import { Fragment, type ReactElement, type ReactNode, useEffect, useState } from 'react';
import { graphql } from '@/lib/graphql-document';
import { graphqlRequest } from '../../lib/graphql-client';
import { notDone } from '../../lib/graphql-failure';
import { cardPlace } from '../../lib/invitation-cards/limits';
import BusyButton from '../BusyButton';
import StackTable from '../DataTable';
import { MysticEyeIcon } from '../IconTip/icons';
import { ModalButton } from '../Modal';
import LocalTime from '../LocalTime';
import Notice from '../Notice';
import { CardAttemptsBodySkeleton } from './skeleton';
import { userListHref } from '../UserList/href';
import LoadingStatus from '../Skeleton/loading-status';
import { OpenModalLink } from '../Modal';
import { batchName } from '../../lib/invitation-cards/batch-name';
import type { CardAttemptEntry, CardAttemptReason } from './types';

export const ATTEMPTS_NOT_LOADED = notDone('The attempts', 'loaded', {
  plural: true,
  next: 'Reload the page.',
});

// The refused opens of one batch's cards: who tried, why it was refused, how often, and when last. The keeper opens it
// from the Invitation Cards tab, and the page is read when it opens, so the tab itself carries only the count
// (claude-docs/components/admin-cards.md, "Refused Opens (`attempts.tsx`)").

const PAGE_SIZE = 20;

const NO_FILTER = { query: '', awaitingApproval: false };

const CardAttemptsDocument = graphql(`
  query InvitationCardAttempts($batchId: ID!, $first: Int!, $after: String) {
    invitationCardAttempts(batchId: $batchId, first: $first, after: $after) {
      edges {
        node {
          id
          reason
          attempts
          cardPosition
          firstAttemptedAt
          lastAttemptedAt
          account {
            id
            name
            email
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

const REASON_LABEL: Record<CardAttemptReason, string> = {
  revoked: 'Revoked',
  expired: 'Expired',
  accepted: 'Accepted by another account',
};

// An address with a break opportunity before the @ and each dot, so a long one wraps between its parts only.
const breakable = (email: string | null): ReactNode =>
  email?.split(/(?=[@.])/).map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {part}
    </Fragment>
  ));

const AttemptList = ({ batchId }: { batchId: string }): ReactElement => {
  const [attempts, setAttempts] = useState<CardAttemptEntry[]>([]);
  const [after, setAfter] = useState<string | null>();
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    graphqlRequest(CardAttemptsDocument, {
      batchId,
      first: PAGE_SIZE,
      after: asked,
    })
      .then((data) => {
        if (!current) return;
        const page = data.invitationCardAttempts;
        setAttempts((held) => [
          ...held,
          ...page.edges.map(({ node }) => ({
            id: node.id,
            reason: node.reason,
            attempts: node.attempts,
            cardPosition: node.cardPosition ?? null,
            firstAttemptedAt: new Date(node.firstAttemptedAt),
            lastAttemptedAt: new Date(node.lastAttemptedAt),
            accountId: node.account?.id ?? null,
            accountName: node.account?.name ?? null,
            accountEmail: node.account?.email ?? null,
          })),
        ]);
        setMore(page.pageInfo.hasNextPage);
        setAfter(page.pageInfo.endCursor);
        setFailed(false);
        setLoading(false);
      })
      .catch(() => {
        if (!current) return;
        setFailed(true);
        setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [batchId, asked]);

  if (failed) return <Notice kind="error">{ATTEMPTS_NOT_LOADED}</Notice>;
  // The first read has no rows to keep on screen, so the table's own skeleton stands in, with the
  // one "Loading" status the skeleton leaves to its host; a later page keeps its rows and busies
  // the Show More button instead (claude-docs/loading.md).
  const reading = loading && attempts.length === 0;
  return (
    <>
      <p>Each card here already admits nobody. Further tries are refused and counted below.</p>
      {reading ? (
        <LoadingStatus>
          <CardAttemptsBodySkeleton />
        </LoadingStatus>
      ) : (
        <StackTable
          aria-label={`Refused Tries on ${batchName(batchId)}`}
          columns={[
            {
              heading: 'Name',
              cell: (a) =>
                a.accountId && a.accountName ? (
                  <OpenModalLink
                    href={userListHref(NO_FILTER, undefined, a.accountId, 'invitation-cards')}
                    heading={{
                      eyebrow: 'User',
                      title: a.accountName,
                      qualifier: <span className="user-list__modal-email">{a.accountEmail}</span>,
                    }}
                  >
                    {a.accountName}
                  </OpenModalLink>
                ) : (
                  'Removed account'
                ),
            },
            {
              heading: 'Email',
              cell: (a) => (a.accountId && a.accountName ? breakable(a.accountEmail) : ''),
            },
            {
              heading: 'Card',
              className: 'admin-cards__card-place',
              cell: (a) => {
                if (a.cardPosition === null) return 'Unknown';
                const { sheet, card } = cardPlace(a.cardPosition);
                return `Sheet ${sheet}, Card ${card}`;
              },
            },
            {
              heading: 'Refusal',
              cell: (a) => (
                <>
                  {REASON_LABEL[a.reason]}
                  <span className="admin-cards__refusal-when">
                    {a.attempts === 1 ? (
                      <>
                        Once, <LocalTime at={a.firstAttemptedAt} />
                      </>
                    ) : (
                      <>
                        {a.attempts} times, <LocalTime at={a.firstAttemptedAt} /> to{' '}
                        <LocalTime at={a.lastAttemptedAt} />
                      </>
                    )}
                  </span>
                </>
              ),
            },
          ]}
          rows={attempts}
          rowKey={(a) => a.id}
          className="admin-cards__refused"
          empty="No refused opens."
        />
      )}
      {more && after && (
        <BusyButton
          className="icon-tip__edit"
          busy={loading}
          busyLabel="Showing More"
          disabled={loading}
          onClick={() => {
            setLoading(true);
            setAsked(after);
          }}
        >
          Show More
        </BusyButton>
      )}
    </>
  );
};

const CardAttempts = ({ batchId }: { batchId: string }): ReactElement => (
  <ModalButton
    tip="View Refused Opens"
    label={<MysticEyeIcon />}
    ariaLabel={`View Refused Opens, batch ${batchName(batchId)}`}
    className="icon-tip__edit"
    eyebrow="Refused Opens"
    title={`Batch ${batchName(batchId)}`}
    size="listed"
  >
    {() => <AttemptList batchId={batchId} />}
  </ModalButton>
);

export default CardAttempts;
