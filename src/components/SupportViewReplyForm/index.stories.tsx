import type { Meta } from '@storybook/nextjs-vite';
import type { ReactElement, ReactNode } from 'react';
import type { RequestHandler } from 'msw';
import { fn } from 'storybook/test';
import { ReplyToSupportRequestByViewTokenDocument } from '@/gql/graphql';
import {
  answerMutation,
  hangOperation,
  refusal,
  useMockHandlers,
} from '../../../.storybook/mock-api';
import { press, setInputValue, useSteps } from '../../../.storybook/press';
import SupportViewReplyForm from '.';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Support / Support View Reply Form',
} satisfies Meta;
export default meta;

const SENT: readonly RequestHandler[] = [
  answerMutation(ReplyToSupportRequestByViewTokenDocument, () => ({
    replyToSupportRequestByViewToken: true,
  })),
];
const SENDING: readonly RequestHandler[] = [
  hangOperation('mutation', ReplyToSupportRequestByViewTokenDocument),
];
const REFUSED: readonly RequestHandler[] = [
  answerMutation(ReplyToSupportRequestByViewTokenDocument, () =>
    refusal({
      message: 'You have sent too many replies today. Try again later.',
      code: 'RATE_LIMITED',
    }),
  ),
];

const sent = fn();

const Form = ({
  answers = [],
  steps = [],
}: {
  answers?: readonly RequestHandler[];
  steps?: readonly (() => void)[];
}): ReactElement => {
  useMockHandlers(answers);
  useSteps(steps);
  return (
    <main className="page-frame page-frame--narrow">
      <SupportViewReplyForm token="testwort-token" onSent={sent} />
    </main>
  );
};

const type = () => {
  const box = document.querySelector<HTMLTextAreaElement>('textarea[name="body"]');
  if (box) setInputValue(box, 'Thank you, that fixed it for me.');
};
const send = () => press('Reply');

const FORM_STATES: Record<string, ReactNode> = {
  Empty: <Form />,
  Typed: <Form steps={[type]} />,
  Sending: <Form answers={SENDING} steps={[type, send]} />,
  Sent: <Form answers={SENT} steps={[type, send]} />,
  Refused: <Form answers={REFUSED} steps={[type, send]} />,
};

export const States: Story = {
  args: { state: 'Empty' },
  argTypes: {
    state: { control: 'select', options: Object.keys(FORM_STATES), mapping: FORM_STATES },
  },
  render: ({ state }) => <div>{state}</div>,
};
