import type { Meta } from '@storybook/nextjs-vite';
import { StatesGrid } from '../../../.storybook/states-grid';
import ConfirmEmailLink from '.';
import type { Story } from '../types';

const meta = {
  title: 'Sign In / Confirm Email Link',
} satisfies Meta;
export default meta;

export const States: Story = {
  render: () => (
    <StatesGrid
      cell="14rem"
      states={{
        Quiet: <ConfirmEmailLink href="/account/email" />,
        Solid: <ConfirmEmailLink href="/account/email" tone="solid" />,
      }}
    />
  ),
};
