import type { Meta } from '@storybook/nextjs-vite';
import type { ReactNode } from 'react';
import PageHeader from '../PageHeader';
import PageNav from '../PageNav';
import type { PageNavEntry } from '../PageNav/types';
import PageWithNav from '.';
import type { StateStory as Story } from '../types';

// Each state is drawn as a `div` so the story holds no second `main` landmark.
const meta = {
  title: 'Layout / Page With Nav',
} satisfies Meta;
export default meta;

const MENU: PageNavEntry[] = [
  { href: '#account', label: 'Account' },
  { href: '#security', label: 'Security' },
];

const STATES: Record<string, ReactNode> = {
  'With Heading': (
    <PageWithNav as="div">
      <PageHeader title="Settings" />
      <PageNav label="On This Page" entries={MENU} />
      <p>A page with a jump menu beside its sections.</p>
    </PageWithNav>
  ),
  Headless: (
    <PageWithNav as="div" headless>
      <PageNav label="On This Page" entries={MENU} />
      <p>A tab of a tabbed page, with no heading above the menu.</p>
    </PageWithNav>
  ),
};

export const States: Story = {
  args: { state: 'With Heading' },
  argTypes: { state: { control: 'select', options: Object.keys(STATES), mapping: STATES } },
  render: ({ state }) => <div>{state}</div>,
};
