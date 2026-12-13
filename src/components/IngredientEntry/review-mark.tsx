'use client';

import { type ReactElement, useState } from 'react';
import { graphql } from '@/lib/graphql-document';
import { graphqlRequest } from '../../lib/graphql-client';
import { failureMessage, notDone } from '../../lib/graphql-failure';
import { usePendingNavigation } from '../../lib/navigation';
import { useAnnounce } from '../ClickFeedback/status-region';
import Notice from '../Notice';
import ReviewRow from './review-row';
import type { ReviewMarkProps } from './types';

export const REVIEW_MARK_NOT_SAVED = notDone('The review mark', 'saved');

// The curator's Reviewed switch on a compendium entry: it saves on flip. A switch, not a button that flips its label,
// so the state is the control's own to a screen reader. The service is the guard
// (claude-docs/components/ingredient-entry.md, "Structure").

export const SetCompendiumEntryReviewedDocument = graphql(`
  mutation SetCompendiumEntryReviewed($id: ID!, $reviewed: Boolean!) {
    setCompendiumEntryReviewed(id: $id, reviewed: $reviewed) {
      id
    }
  }
`);

export default function ReviewMark({
  ingredientId,
  reviewedAt,
  alongside,
}: ReviewMarkProps): ReactElement {
  const { refresh, pending } = usePendingNavigation();
  const announce = useAnnounce();
  // The switch's state from the flip until the page is read again and brings its own: kept past the
  // request so the switch does not flick back while the page reloads, dropped when the page's
  // answer changes. Whether a request is out is a separate flag, so the next flip is never refused.
  const [sent, setSent] = useState<boolean>();
  const [pageAnswer, setPageAnswer] = useState(reviewedAt);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string>();
  if (pageAnswer !== reviewedAt) {
    setPageAnswer(reviewedAt);
    setSent(undefined);
  }
  const reviewed = sent ?? reviewedAt !== null;
  // Busy from the flip until the page's new answer arrives (`sent` is dropped then), and while the
  // refresh shows as pending. The switch stays enabled: a flip while a request is out is ignored in
  // `change`, and a disabled switch would draw the dashed look, a different message.
  const waiting = busy || pending || sent !== undefined;

  async function change(next: boolean) {
    if (busy) return;
    setBusy(true);
    setSent(next);
    setRefusal(undefined);
    try {
      await graphqlRequest(SetCompendiumEntryReviewedDocument, {
        id: ingredientId,
        reviewed: next,
      });
      announce(next ? 'Marked reviewed.' : 'Marked as needing review.');
      refresh();
    } catch (error) {
      setSent(undefined);
      setRefusal(failureMessage(error, REVIEW_MARK_NOT_SAVED));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ReviewRow
      standing={reviewedAt !== null}
      reviewedAt={reviewedAt}
      checked={reviewed}
      busy={waiting}
      alongside={alongside}
      onChange={(next) => void change(next)}
    >
      {refusal && <Notice kind="error">{refusal}</Notice>}
    </ReviewRow>
  );
}
