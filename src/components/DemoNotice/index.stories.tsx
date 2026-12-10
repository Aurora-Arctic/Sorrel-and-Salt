import type { Meta } from '@storybook/nextjs-vite';
import { DEMO_NOTICE, DEMO_OWNER_NOTICE } from '@/lib/demo-notice';
import { StatesGrid } from '../../../.storybook/states-grid';
import DemoNotice from '.';
import type { Story } from '../types';

const meta = {
  title: 'Coven / Demo Notice',
} satisfies Meta;
export default meta;

export const States: Story = {
  render: () => (
    <StatesGrid
      cell="24rem"
      states={{
        'Practitioner or Observer': <DemoNotice slug="demo-coven" text={DEMO_NOTICE} />,
        Steward: <DemoNotice slug="demo-coven" text={DEMO_OWNER_NOTICE} />,
      }}
    />
  ),
};
