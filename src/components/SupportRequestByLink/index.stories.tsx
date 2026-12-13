import type { Meta } from '@storybook/nextjs-vite';
import { type ReactElement, type ReactNode, useLayoutEffect } from 'react';
import type { RequestHandler } from 'msw';
import { SupportRequestByViewTokenDocument } from '@/gql/graphql';
import type { SupportRequestByViewTokenQuery } from '@/gql/graphql';
import { answerQuery, hangOperation, refusal, useMockHandlers } from '../../../.storybook/mock-api';
import SupportRequestByLink from '.';
import { SUPPORT_VIEW_TOKEN_KEY } from './storage';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Support / Support Request By Link',
} satisfies Meta;
export default meta;

const OPEN: SupportRequestByViewTokenQuery['supportRequestByViewToken'] = {
  id: 'request-1',
  about: 'bug',
  status: 'open',
  subject: 'Testwort Will Not Save',
  message: 'The Testwort form loses my changes when I press Save.',
  sentAt: '2026-03-01T09:30:00Z',
  replies: [],
};
const STAFF_REPLY: (typeof OPEN)['replies'][number] = {
  id: 'reply-1',
  authorRole: 'staff',
  body: 'Thank you. Which browser are you using?',
  sentAt: '2026-03-01T11:00:00Z',
};

const finding = (found: typeof OPEN): readonly RequestHandler[] => [
  answerQuery(SupportRequestByViewTokenDocument, () => ({ supportRequestByViewToken: found })),
];

const FOUND_OPEN = finding(OPEN);
const FOUND_WAITING = finding({
  ...OPEN,
  status: 'waiting_on_sender',
  replies: [STAFF_REPLY],
});
const FOUND_REPLIED = finding({
  ...OPEN,
  replies: [
    STAFF_REPLY,
    { id: 'reply-2', authorRole: 'sender', body: 'I use Firefox.', sentAt: '2026-03-01T12:00:00Z' },
  ],
});
const FOUND_RESOLVED = finding({ ...OPEN, status: 'resolved', replies: [STAFF_REPLY] });
const LOADING: readonly RequestHandler[] = [
  hangOperation('query', SupportRequestByViewTokenDocument),
];
const NOT_FOUND: readonly RequestHandler[] = [
  answerQuery(SupportRequestByViewTokenDocument, () =>
    refusal({ message: 'No such support request', code: 'NOT_FOUND' }),
  ),
];
const FAILED: readonly RequestHandler[] = [
  answerQuery(SupportRequestByViewTokenDocument, () =>
    refusal({
      message: 'You have opened your request too many times today. Try again later.',
      code: 'RATE_LIMITED',
    }),
  ),
];

const Link = ({
  answers,
  token = 'testwort-token',
}: {
  answers: readonly RequestHandler[];
  token?: string | null;
}): ReactElement => {
  useMockHandlers(answers);
  // Runs before the component's own effects read the stored token.
  useLayoutEffect(() => {
    if (token === null) window.sessionStorage.removeItem(SUPPORT_VIEW_TOKEN_KEY);
    else window.sessionStorage.setItem(SUPPORT_VIEW_TOKEN_KEY, token);
    return () => window.sessionStorage.removeItem(SUPPORT_VIEW_TOKEN_KEY);
  }, [token]);
  return (
    <main className="page-frame">
      <SupportRequestByLink />
    </main>
  );
};

// Sending a reply is drawn in the Support View Reply Form story, not here. A closed request has no state: the
// server answers its link as not found.
const LINK_STATES: Record<string, ReactNode> = {
  Loading: <Link answers={LOADING} />,
  Open: <Link answers={FOUND_OPEN} />,
  'Waiting On Sender': <Link answers={FOUND_WAITING} />,
  'Sender Replied': <Link answers={FOUND_REPLIED} />,
  Resolved: <Link answers={FOUND_RESOLVED} />,
  'No Link': <Link answers={[]} token={null} />,
  'Link Not Found': <Link answers={NOT_FOUND} />,
  Failed: <Link answers={FAILED} />,
};

export const States: Story = {
  args: { state: 'Open' },
  argTypes: {
    state: { control: 'select', options: Object.keys(LINK_STATES), mapping: LINK_STATES },
  },
  render: ({ state }) => <div>{state}</div>,
};
