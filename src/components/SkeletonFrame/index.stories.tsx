import type { Meta } from '@storybook/nextjs-vite';
import type { ReactElement, ReactNode } from 'react';
import Skeleton from '../Skeleton';
import { framed, SkeletonContextRow } from '.';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Feedback / Skeleton Frame',
} satisfies Meta;
export default meta;

const Page = (): ReactElement => <Skeleton shape="block" count={3} />;
const InCoven = framed('coven', Page);
const InHelp = framed('help', Page);

const STATES: Record<string, ReactNode> = {
  'Context Row': <SkeletonContextRow />,
  'Page In A Coven Frame': <InCoven />,
  'Page In A Help Frame': <InHelp />,
};

export const States: Story = {
  args: { state: 'Context Row' },
  argTypes: { state: { control: 'select', options: Object.keys(STATES), mapping: STATES } },
  render: ({ state }) => <div>{state}</div>,
};
