import type { Meta } from '@storybook/nextjs-vite';
import type { ReactElement, ReactNode } from 'react';
import type { RequestHandler } from 'msw';
import { hangFiles, missingFiles, serveFiles, useMockHandlers } from '../../../.storybook/mock-api';
import { press, setInputValue, useSteps } from '../../../.storybook/press';
import BusinessCards from '.';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Admin / Business Cards',
} satisfies Meta;
export default meta;

// The form fetches six font and picture files before it lets anyone press Generate, and the workshop serves none of
// them. Each state answers those requests itself; the PDF is never built, because Generate would save a file.
const FILES = '/invitation-cards/*';
const SERVED: readonly RequestHandler[] = [serveFiles(FILES)];
const MISSING: readonly RequestHandler[] = [missingFiles(FILES)];
const LOADING: readonly RequestHandler[] = [hangFiles(FILES)];

const fill = (name: string, value: string) => () => {
  const input = document.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  if (input) setInputValue(input, value);
};
const FILLED = [
  fill('name', 'Testwort Keeper'),
  fill('email', 'keeper@testwort.example'),
  fill('phone', '2025550123'),
];

const Form = ({
  answers,
  steps = [],
}: {
  answers: readonly RequestHandler[];
  steps?: readonly (() => void)[];
}): ReactElement => {
  useMockHandlers(answers);
  useSteps(steps);
  return (
    <main className="page-frame page-frame--narrow">
      <BusinessCards />
    </main>
  );
};

const FORM_STATES: Record<string, ReactNode> = {
  'Loading Pictures': <Form answers={LOADING} />,
  'Pictures Missing': <Form answers={MISSING} />,
  Empty: <Form answers={SERVED} />,
  Filled: <Form answers={SERVED} steps={FILLED} />,
  'Filled With Backs': (
    <Form
      answers={SERVED}
      steps={[
        ...FILLED,
        () => document.querySelector<HTMLInputElement>('input[name="backs"]')?.click(),
      ]}
    />
  ),
  'Generate With Nothing Typed': <Form answers={SERVED} steps={[() => press('Generate')]} />,
};

export const States: Story = {
  args: { state: 'Empty' },
  argTypes: {
    state: { control: 'select', options: Object.keys(FORM_STATES), mapping: FORM_STATES },
  },
  render: ({ state }) => <div>{state}</div>,
};
