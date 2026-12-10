import type { Meta } from '@storybook/nextjs-vite';
import type { ReactNode } from 'react';
import { HelpArticleTitle, HelpFrame, HelpHeading, HelpPageHead } from '.';
import type { StateStory as Story } from '../types';

const meta = {
  title: 'Help / Help Chrome',
} satisfies Meta;
export default meta;

// The same page drawn on its own, with a keeper's pencil, and under the public help header's frame, where each
// heading stands one level up.
const Page = ({ edit, level }: { edit?: boolean; level?: 'h1' | 'h2' | 'article' }): ReactNode => (
  <main className="page-frame">
    <HelpPageHead />
    <HelpArticleTitle
      title="Testwort Basics"
      level={level}
      editHref={edit ? '/keepers/help/guide-1' : undefined}
    />
    <HelpHeading level={3} up={level === 'h1' ? true : undefined}>
      Adding Testwort
    </HelpHeading>
    <p>Press Add, name the Testwort, and save it.</p>
  </main>
);

const CHROME_STATES: Record<string, ReactNode> = {
  'Standing Alone': <Page />,
  'With Edit Pencil': <Page edit />,
  'Under The Help Header': (
    <HelpFrame>
      <Page level="article" />
    </HelpFrame>
  ),
  'Under The Help Header With Edit Pencil': (
    <HelpFrame>
      <Page level="article" edit />
    </HelpFrame>
  ),
  'Title As The Page Heading': <Page level="h1" />,
};

export const States: Story = {
  args: { state: 'Standing Alone' },
  argTypes: {
    state: { control: 'select', options: Object.keys(CHROME_STATES), mapping: CHROME_STATES },
  },
  render: ({ state }) => <div>{state}</div>,
};
