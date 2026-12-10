import type { Meta } from '@storybook/nextjs-vite';
import type { ReactNode } from 'react';
import { fn } from 'storybook/test';
import { ErrorScreen, NotFoundScreen } from '.';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Pages / Error Screens',
} satisfies Meta;
export default meta;

// Next gives a server error a digest, which the screen shows as its reference.
const failure = Object.assign(new Error('Testwort could not be loaded'), { digest: '1234567890' });
const retry = fn();

const STATES: Record<string, ReactNode> = {
  'Page Not Found': <NotFoundScreen />,
  'Page Not Found Within Main': <NotFoundScreen withinMain />,
  'Something Went Wrong': <ErrorScreen error={failure} retry={retry} />,
};

export const States: Story = {
  args: { state: 'Page Not Found' },
  argTypes: { state: { control: 'select', options: Object.keys(STATES), mapping: STATES } },
  render: ({ state }) => <div>{state}</div>,
};
