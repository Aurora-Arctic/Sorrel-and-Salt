import type { Meta } from '@storybook/nextjs-vite';
import type { ReactElement, ReactNode } from 'react';
import type { RequestHandler } from 'msw';
import { AgreeToTermsDocument } from '@/gql/graphql';
import {
  answerMutation,
  hangOperation,
  refusal,
  useMockHandlers,
} from '../../../.storybook/mock-api';
import { press, useSteps } from '../../../.storybook/press';
import TermsAgreement from '.';
import type { TermsAgreementProps } from './types';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Account / Terms Agreement',
} satisfies Meta;
export default meta;

const VERSION = { terms: 3, disclaimer: 2, ethics: 1 };

const NEVER_AGREED: TermsAgreementProps = {
  version: VERSION,
  changed: ['terms', 'disclaimer', 'code-of-ethics'],
  updatedOn: '2026-03-01',
  destination: '/coven/fixture',
};
const ONE_CHANGED: TermsAgreementProps = { ...NEVER_AGREED, changed: ['disclaimer'] };

const WAITING: readonly RequestHandler[] = [hangOperation('mutation', AgreeToTermsDocument)];
const REFUSED: readonly RequestHandler[] = [
  answerMutation(AgreeToTermsDocument, () =>
    refusal({
      message:
        'The terms changed while you were reading them. Reload the page and read the new version.',
      code: 'VALIDATION',
      fieldErrors: [
        {
          path: ['version'],
          message:
            'The terms changed while you were reading them. Reload the page and read the new version.',
        },
      ],
    }),
  ),
];

const Agreement = ({
  props,
  answers = [],
  steps = [],
}: {
  props: TermsAgreementProps;
  answers?: readonly RequestHandler[];
  steps?: readonly (() => void)[];
}): ReactElement => {
  useMockHandlers(answers);
  useSteps(steps);
  return (
    <main className="page-frame page-frame--narrow">
      <div className="panel">
        <TermsAgreement {...props} />
      </div>
    </main>
  );
};

const agree = () => press('Agree & Continue');

// A success ends in a full navigation away from the story, so it is not drawn.
const TERMS_STATES: Record<string, ReactNode> = {
  'Never Agreed': <Agreement props={NEVER_AGREED} />,
  'One Document Changed': <Agreement props={ONE_CHANGED} />,
  Agreeing: <Agreement props={NEVER_AGREED} answers={WAITING} steps={[agree]} />,
  Refused: <Agreement props={NEVER_AGREED} answers={REFUSED} steps={[agree]} />,
};

export const States: Story = {
  args: { state: 'Never Agreed' },
  argTypes: {
    state: { control: 'select', options: Object.keys(TERMS_STATES), mapping: TERMS_STATES },
  },
  render: ({ state }) => <div>{state}</div>,
};
