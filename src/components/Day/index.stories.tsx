import type { Meta } from '@storybook/nextjs-vite';
import { StatesGrid } from '../../../.storybook/states-grid';
import Day from '.';
import type { Story } from '../types';

const meta = {
  title: 'Display / Day',
} satisfies Meta;
export default meta;

export const States: Story = {
  render: () => (
    <StatesGrid
      cell="12rem"
      states={{
        'Midday In UTC': <Day at={new Date('2026-10-30T12:00:00.000Z')} />,
        'Late Evening In UTC': <Day at={new Date('2026-10-30T23:59:00.000Z')} />,
      }}
    />
  ),
};
