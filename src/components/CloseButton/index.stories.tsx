import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import CloseButton from '.';

const meta = {
  title: 'Surfaces / Close Button',
  component: CloseButton,
  args: { onClick: fn() },
} satisfies Meta<typeof CloseButton>;
export default meta;

export const Default: StoryObj<typeof meta> = {};
