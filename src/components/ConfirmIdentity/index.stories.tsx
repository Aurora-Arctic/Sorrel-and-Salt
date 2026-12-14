import type { Meta } from '@storybook/nextjs-vite';
import ConfirmIdentity from '.';
import type { Story } from '../types';

const meta = {
  title: 'Account / Confirm Identity',
} satisfies Meta;
export default meta;

const noop = () => {};

export const EveryWay: Story = {
  render: () => (
    <ConfirmIdentity
      ways={{ passkeys: 1, password: true, providers: ['google', 'discord'] }}
      onConfirmed={noop}
      onClose={noop}
    />
  ),
};

export const ProvidersOnly: Story = {
  render: () => (
    <ConfirmIdentity
      ways={{ passkeys: 0, password: false, providers: ['discord'] }}
      onConfirmed={noop}
      onClose={noop}
    />
  ),
};
