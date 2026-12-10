import type { Meta } from '@storybook/nextjs-vite';
import EmptyMark from '.';
import type { Story } from '../types';

const meta = {
  title: 'Display / Empty Mark',
} satisfies Meta;
export default meta;

export const Default: Story = {
  render: () => (
    <p>
      <EmptyMark /> g
    </p>
  ),
};
