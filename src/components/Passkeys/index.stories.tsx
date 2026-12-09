import type { Meta } from '@storybook/nextjs-vite';
import { hangAuth, refuseAuth } from '../../../.storybook/mock-api';
import { press, useSteps } from '../../../.storybook/press';
import { StatesGrid } from '../../../.storybook/states-grid';
import Passkeys from '.';
import type { AccountPasskey } from '../../lib/types';
import type { Story } from '../types';

const meta = {
  title: 'Account / Passkeys',
} satisfies Meta;
export default meta;

const PASSKEYS: AccountPasskey[] = [
  {
    id: '00000000-0000-4000-8000-000000000401',
    name: 'Testwort Laptop',
    createdAt: '2026-03-14T09:30:00.000Z',
  },
  { id: '00000000-0000-4000-8000-000000000402', name: null, createdAt: '2026-05-02T18:05:00.000Z' },
];

export const States: Story = {
  render: () => (
    <StatesGrid
      cell="24rem"
      states={{
        Empty: <Passkeys passkeys={[]} />,
        'One Passkey': <Passkeys passkeys={PASSKEYS.slice(0, 1)} />,
        'Named and Unnamed': <Passkeys passkeys={PASSKEYS} />,
      }}
    />
  ),
};

// The prompt is the browser's own, so the story stops at the request the plugin sends first.
export const Pending: Story = {
  beforeEach: ({ msw }) => msw.use(hangAuth()),
  render: function Render() {
    useSteps([() => press('Add a Passkey')]);
    return <Passkeys passkeys={PASSKEYS} />;
  },
};

export const Failed: Story = {
  tags: ['expects-failed-request'],
  beforeEach: ({ msw }) => msw.use(refuseAuth()),
  render: function Render() {
    useSteps([() => press('Add a Passkey')]);
    return <Passkeys passkeys={PASSKEYS} />;
  },
};

// The confirm sits in the open dialog; `press` and `pressLast` would reach a row's Remove instead.
const confirmRemoval = (): void =>
  [...document.querySelectorAll<HTMLButtonElement>('dialog[open] button')]
    .find((button) => button.textContent === 'Remove')
    ?.click();

export const RemovalRefused: Story = {
  tags: ['expects-failed-request'],
  beforeEach: ({ msw }) => msw.use(refuseAuth()),
  render: function Render() {
    useSteps([() => press('Remove Testwort Laptop'), confirmRemoval], 300);
    return <Passkeys passkeys={PASSKEYS} />;
  },
};

export const Renaming: Story = {
  render: function Render() {
    useSteps([() => press('Rename Testwort Laptop')]);
    return <Passkeys passkeys={PASSKEYS} />;
  },
};
