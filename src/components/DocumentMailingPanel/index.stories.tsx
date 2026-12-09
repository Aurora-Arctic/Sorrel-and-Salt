import type { Meta } from '@storybook/nextjs-vite';
import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import type { RequestHandler } from 'msw';
import type { DocumentMailingOverview } from '@/modules/documents';
import { EmailDocumentsToEveryAccountDocument, ResumeDocumentMailingDocument } from '@/gql/graphql';
import {
  answerMutation,
  hangOperation,
  refusal,
  useMockHandlers,
} from '../../../.storybook/mock-api';
import { press, pressLast, setInputValue, useSteps } from '../../../.storybook/press';
import DocumentMailingPanel from '.';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Admin / Document Mailing Panel',
} satisfies Meta;
export default meta;

const TERMS = { key: 'terms', title: 'Terms of Use', versionNumber: 3 };
const DISCLAIMER = { key: 'disclaimer', title: 'Disclaimer', versionNumber: 2 };

const PENDING = [
  { documentId: 'document-1', versionId: 'version-1', ...TERMS, inMailing: false },
  { documentId: 'document-2', versionId: 'version-2', ...DISCLAIMER, inMailing: false },
];

const mailing = (
  state: DocumentMailingOverview['open'][number]['state'],
  reached: number,
): DocumentMailingOverview['open'][number] => ({
  id: 'mailing-1',
  documents: [TERMS],
  state,
  reached,
  recipientCount: 1200,
  startedAt: new Date('2026-03-01T09:00:00Z'),
  finishedAt: state === 'sent' ? new Date('2026-03-04T09:00:00Z') : null,
});

const NOTHING_CHANGED: DocumentMailingOverview = {
  pending: [],
  accountCount: 1200,
  days: 6,
  canSend: false,
  open: [],
  lastSent: null,
};
const READY: DocumentMailingOverview = { ...NOTHING_CHANGED, pending: PENDING, canSend: true };
const AFTER_A_MAILING: DocumentMailingOverview = {
  ...NOTHING_CHANGED,
  lastSent: mailing('sent', 1200),
};
const SENDING: DocumentMailingOverview = {
  ...READY,
  pending: [{ ...PENDING[1], inMailing: false }],
  open: [mailing('sending', 400)],
};
const WAITING: DocumentMailingOverview = { ...NOTHING_CHANGED, open: [mailing('waiting', 800)] };
const QUEUED: DocumentMailingOverview = { ...NOTHING_CHANGED, open: [mailing('queued', 0)] };
const PAUSED: DocumentMailingOverview = {
  ...NOTHING_CHANGED,
  pending: [{ ...PENDING[0], inMailing: true }],
  open: [mailing('paused', 500)],
};

const RESUMED: readonly RequestHandler[] = [
  answerMutation(ResumeDocumentMailingDocument, () => ({
    resumeDocumentMailing: { canSend: true },
  })),
];
const RESUME_WAITING: readonly RequestHandler[] = [
  hangOperation('mutation', ResumeDocumentMailingDocument),
];
const RESUME_REFUSED: readonly RequestHandler[] = [
  answerMutation(ResumeDocumentMailingDocument, () =>
    refusal({
      message: 'Only a paused mailing can be resumed',
      code: 'VALIDATION',
      fieldErrors: [],
    }),
  ),
];

const SENT: readonly RequestHandler[] = [
  answerMutation(EmailDocumentsToEveryAccountDocument, () => ({
    emailDocumentsToEveryAccount: { canSend: false },
  })),
];
const SEND_WAITING: readonly RequestHandler[] = [
  hangOperation('mutation', EmailDocumentsToEveryAccountDocument),
];
const SEND_REFUSED: readonly RequestHandler[] = [
  answerMutation(EmailDocumentsToEveryAccountDocument, () =>
    refusal({
      message: 'The documents to email have changed. Reload the page and write a summary for each.',
      code: 'VALIDATION',
      fieldErrors: [],
    }),
  ),
];

// A success leaves the confirm busy until the page is read again, which the workshop does not do, so
// `after` is the overview that second read returns, shown once the answer is in.
const Panel = ({
  overview,
  after,
  answers = RESUMED,
  steps = [],
}: {
  overview: DocumentMailingOverview;
  after?: DocumentMailingOverview;
  answers?: readonly RequestHandler[];
  steps?: readonly (() => void)[];
}): ReactElement => {
  const [shown, setShown] = useState(overview);
  useMockHandlers(answers);
  useSteps(after ? [...steps, () => setShown(after)] : steps, 300);
  return (
    <main className="page-frame">
      <DocumentMailingPanel overview={shown} />
    </main>
  );
};

const openResume = () => press('Resume Mailing');
const confirmResume = () => pressLast('Resume Mailing');

const typeSummaries = () => {
  for (const id of ['version-1', 'version-2']) {
    const box = document.querySelector<HTMLTextAreaElement>(`textarea[name="summary-${id}"]`);
    if (box) setInputValue(box, 'The wording was tidied.');
  }
};
const openSend = () => press('Email Every Account');
const confirmSend = () => pressLast('Send Emails');
const TYPED = [typeSummaries];

const MAILING_STATES: Record<string, ReactNode> = {
  'Nothing Changed': <Panel overview={NOTHING_CHANGED} />,
  'Ready To Send': <Panel overview={READY} />,
  'Sent Before': <Panel overview={AFTER_A_MAILING} />,
  'Sending Now': <Panel overview={SENDING} />,
  'Waiting For Tomorrow': <Panel overview={WAITING} />,
  'Queued Behind Another': <Panel overview={QUEUED} />,
  Paused: <Panel overview={PAUSED} />,
  'Resume Question': <Panel overview={PAUSED} steps={[openResume]} />,
  Resuming: (
    <Panel overview={PAUSED} answers={RESUME_WAITING} steps={[openResume, confirmResume]} />
  ),
  Resumed: (
    <Panel
      overview={PAUSED}
      after={{ ...PAUSED, open: [mailing('sending', 500)] }}
      steps={[openResume, confirmResume]}
    />
  ),
  'Resume Refused': (
    <Panel overview={PAUSED} answers={RESUME_REFUSED} steps={[openResume, confirmResume]} />
  ),
  'Send Question': <Panel overview={READY} steps={[...TYPED, openSend]} />,
  'Send Waiting': (
    <Panel overview={READY} answers={SEND_WAITING} steps={[...TYPED, openSend, confirmSend]} />
  ),
  'Send Refused': (
    <Panel overview={READY} answers={SEND_REFUSED} steps={[...TYPED, openSend, confirmSend]} />
  ),
  Sent: (
    <Panel
      overview={READY}
      after={{ ...NOTHING_CHANGED, open: [mailing('sending', 0)] }}
      answers={SENT}
      steps={[...TYPED, openSend, confirmSend]}
    />
  ),
};

export const States: Story = {
  args: { state: 'Nothing Changed' },
  argTypes: {
    state: { control: 'select', options: Object.keys(MAILING_STATES), mapping: MAILING_STATES },
  },
  render: ({ state }) => <div>{state}</div>,
};
