'use client';

import { type FormEvent, type ReactElement, useState } from 'react';
import { graphql } from '@/lib/graphql-document';
import { notDone } from '../../lib/graphql-failure';
import type { FieldFormat } from '../../lib/types';
import { graphqlRequest } from '../../lib/graphql-client';
import {
  ISSUE_LINK_EXPECTED,
  ISSUE_LINK_HINT,
  ISSUE_REPOSITORY,
  normaliseIssueLink,
} from '../../lib/support-path';
import BusyButton from '../BusyButton';
import { PlainTextField } from '../Field';
import IconTip from '../IconTip';
import { PencilIcon } from '../IconTip/icons';
import { DiscardQuestion, useDiscardGuard } from '../Modal';
import Notice from '../Notice';
import { issueLabel } from './issue-link';
import type { SupportRequestDetailEntry } from './types';
import { useSupportAction } from './use-support-action';

export const ISSUE_LINK_NOT_SAVED = notDone('The issue link', 'saved');

// A keeper tracks a bug in GitHub by hand and pastes the issue's address here to link it. Nothing is
// copied from the request into GitHub, as its message could hold private information.

const SetIssueUrlDocument = graphql(`
  mutation SetSupportRequestIssueUrl($id: ID!, $issueUrl: String) {
    setSupportRequestIssueUrl(id: $id, issueUrl: $issueUrl) {
      id
    }
  }
`);

/** A board link becomes the plain issue address on blur; anything else stays as typed, for the refusal to name. */
const tidyIssueLink: FieldFormat = (text) =>
  normaliseIssueLink(text, ISSUE_REPOSITORY) ?? text.trim();

const IssuePanel = ({
  request,
  canEdit = true,
}: {
  request: SupportRequestDetailEntry;
  /** A curator reads the link and cannot change it, so the pencil and the address form are left out. */
  canEdit?: boolean;
}): ReactElement => {
  const [editing, setEditing] = useState(false);
  const [address, setAddress] = useState(request.issueUrl ?? '');
  const [refused, setRefused] = useState(false);
  const { busy, failure, run } = useSupportAction('issueUrl');
  const changed = address.trim() !== (request.issueUrl ?? '');
  const discard = useDiscardGuard(changed);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const link = address.trim() === '' ? null : normaliseIssueLink(address, ISSUE_REPOSITORY);
    if (address.trim() !== '' && link === null) {
      setRefused(true);
      return;
    }
    void run(
      () => graphqlRequest(SetIssueUrlDocument, { id: request.id, issueUrl: link }),
      link ? 'Issue address saved.' : 'Issue address removed.',
      ISSUE_LINK_NOT_SAVED,
    );
  }

  const showForm = canEdit && (!request.issueUrl || editing);

  return (
    <section
      className={
        canEdit ? 'support-detail__issue' : 'support-detail__issue support-detail__issue--plain'
      }
      aria-label="Issue"
    >
      <h3>Issue</h3>
      {request.issueUrl && (
        <div className="support-detail__issue-line">
          {canEdit && !editing && (
            <IconTip tip="Change Issue Address">
              <button
                type="button"
                className="support-detail__icon support-detail__icon--standard"
                onClick={() => setEditing(true)}
              >
                <PencilIcon />
                <span className="visually-hidden">Change Issue Address</span>
              </button>
            </IconTip>
          )}
          <a href={request.issueUrl} target="_blank" rel="noopener noreferrer">
            {issueLabel(request.issueUrl)}
          </a>
        </div>
      )}
      {showForm && (
        <form className="form" noValidate onSubmit={submit}>
          {failure.alert && <Notice kind="error">{failure.alert}</Notice>}
          <PlainTextField
            name="issueUrl"
            label="GitHub Issue"
            note={ISSUE_LINK_HINT}
            type="url"
            autoComplete="off"
            placeholder="Paste a Link"
            format={tidyIssueLink}
            value={address}
            disabled={busy}
            error={refused ? ISSUE_LINK_EXPECTED : failure.field?.message}
            onChange={(next) => {
              setRefused(false);
              setAddress(next);
            }}
          />
          <div className="form__actions">
            <BusyButton
              type="submit"
              className="btn btn--solid btn--medium"
              disabled={!changed || busy}
              busy={busy}
              busyLabel="Saving Issue"
            >
              Save Issue
            </BusyButton>
          </div>
          {discard.asking && <DiscardQuestion guard={discard} />}
        </form>
      )}
    </section>
  );
};

export default IssuePanel;
