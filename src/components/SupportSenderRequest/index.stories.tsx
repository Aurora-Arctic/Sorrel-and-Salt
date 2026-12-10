import type { Meta } from '@storybook/nextjs-vite';
import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import type { RequestHandler } from 'msw';
import { ResolveMySupportRequestDocument, SendSupportMessageDocument } from '@/gql/graphql';
import {
  answerMutation,
  hangOperation,
  refusal,
  useMockHandlers,
} from '../../../.storybook/mock-api';
import { press, setInputValue, useSteps } from '../../../.storybook/press';
import SupportSenderRequest from '.';
import type { SupportSenderRequestEntry } from './types';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Support / Support Sender Request',
} satisfies Meta;
export default meta;

const OPEN: SupportSenderRequestEntry = {
  id: 'request-1',
  about: 'bug',
  subject: 'Testwort Will Not Save',
  status: 'open',
  message: 'The Testwort form loses my changes when I press Save.',
  createdAt: new Date('2026-03-01T09:30:00Z'),
  path: '/coven/fixture/grimoire',
  errorCode: 500,
  replies: [],
  followUpId: null,
  timedOut: null,
};

const STAFF_REPLY = {
  id: 'reply-1',
  body: 'Thank you. Which browser are you using?',
  createdAt: new Date('2026-03-01T11:00:00Z'),
  fromSender: false,
};

const SENT_REPLY = {
  id: 'reply-2',
  body: 'The Testwort still loses my changes.',
  createdAt: new Date('2026-03-01T12:00:00Z'),
  fromSender: true,
};

const WAITING_ON_SENDER: SupportSenderRequestEntry = {
  ...OPEN,
  status: 'waiting_on_sender',
  replies: [STAFF_REPLY],
};
const CLOSED: SupportSenderRequestEntry = { ...OPEN, status: 'closed', replies: [STAFF_REPLY] };

const RESOLVED: readonly RequestHandler[] = [
  answerMutation(ResolveMySupportRequestDocument, () => ({
    resolveMySupportRequest: { id: 'request-1' },
  })),
];
const RESOLVING: readonly RequestHandler[] = [
  hangOperation('mutation', ResolveMySupportRequestDocument),
];
const REPLY_SENT: readonly RequestHandler[] = [
  answerMutation(SendSupportMessageDocument, () => ({ sendSupportMessage: { id: 'request-1' } })),
];
const REPLY_SENDING: readonly RequestHandler[] = [
  hangOperation('mutation', SendSupportMessageDocument),
];
const REPLY_REFUSED: readonly RequestHandler[] = [
  answerMutation(SendSupportMessageDocument, () =>
    refusal({
      message: 'This request changed while you wrote. Reload it and send your message again.',
      code: 'FORBIDDEN',
    }),
  ),
];
const RESOLVE_REFUSED: readonly RequestHandler[] = [
  answerMutation(ResolveMySupportRequestDocument, () =>
    refusal({
      message:
        'A request can be resolved only while it is open or waiting on sender; this one is resolved',
      code: 'FORBIDDEN',
    }),
  ),
];

// A success changes the request on the server and the page reads it again, which the workshop does not
// do, so `after` is the request that second read returns, shown once the answer is in.
const Request = ({
  request,
  after,
  answers = [],
  steps = [],
}: {
  request: SupportSenderRequestEntry;
  after?: SupportSenderRequestEntry;
  answers?: readonly RequestHandler[];
  steps?: readonly (() => void)[];
}): ReactElement => {
  const [shown, setShown] = useState(request);
  useMockHandlers(answers);
  useSteps(after ? [...steps, () => setShown(after)] : steps, 300);
  return (
    <main className="page-frame">
      <SupportSenderRequest request={shown} headingLevel={2} />
    </main>
  );
};

const resolve = () => press('Resolve');
const type = () => {
  const box = document.querySelector<HTMLTextAreaElement>('textarea[name="body"]');
  if (box) setInputValue(box, 'The Testwort still loses my changes.');
};
const reply = () => press('Reply');

const REQUEST_STATES: Record<string, ReactNode> = {
  Open: <Request request={OPEN} />,
  'Waiting On Sender': <Request request={WAITING_ON_SENDER} />,
  'Closed With A Follow-Up': <Request request={{ ...CLOSED, followUpId: 'request-2' }} />,
  'Closed Without A Follow-Up': <Request request={CLOSED} />,
  'Timed Out Until A Date': (
    <Request request={{ ...OPEN, timedOut: { until: new Date('2026-04-01T00:00:00Z') } }} />
  ),
  'Timed Out With No End': <Request request={{ ...OPEN, timedOut: { until: null } }} />,
  Resolving: <Request request={OPEN} answers={RESOLVING} steps={[resolve]} />,
  Resolved: (
    <Request
      request={OPEN}
      after={{ ...OPEN, status: 'resolved' }}
      answers={RESOLVED}
      steps={[resolve]}
    />
  ),
  'Resolve Refused': <Request request={OPEN} answers={RESOLVE_REFUSED} steps={[resolve]} />,
  'Reply Typed': <Request request={OPEN} steps={[type]} />,
  'Reply Sending': <Request request={OPEN} answers={REPLY_SENDING} steps={[type, reply]} />,
  'Reply Sent': (
    <Request
      request={OPEN}
      after={{ ...OPEN, replies: [SENT_REPLY] }}
      answers={REPLY_SENT}
      steps={[type, reply]}
    />
  ),
  'Reply Refused': <Request request={OPEN} answers={REPLY_REFUSED} steps={[type, reply]} />,
};

export const States: Story = {
  args: { state: 'Open' },
  argTypes: {
    state: { control: 'select', options: Object.keys(REQUEST_STATES), mapping: REQUEST_STATES },
  },
  render: ({ state }) => <div>{state}</div>,
};
