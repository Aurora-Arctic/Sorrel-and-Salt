import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { Route } from 'next';
import HelpGuidesBar from '../HelpOutline/guides-bar';
import type { HelpOutlineGuide, HelpOutlineOrderGuide } from '../HelpOutline/types';

// The one list with a Reorder Mode is the Guides bar, so the mode is shown in it rather than round a stand-in list.

const meta = {
  title: 'Controls / Reorder Mode',
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const order: HelpOutlineOrderGuide[] = [
  { id: 'g1', title: 'Testwort Basics', audience: 'public', shown: true },
  { id: 'g2', title: 'Testwort Stock', audience: 'public', shown: true },
  { id: 'g3', title: 'Testwort Drafts', audience: 'public', shown: false },
  { id: 'g4', title: 'Testwort Review', audience: 'staff', shown: true },
];

const guides: HelpOutlineGuide[] = order.map((guide, index) => ({
  ...guide,
  kind: 'guide',
  position: index,
  editHref: `/keepers/help/${guide.id}` as Route,
  href: `/keepers/help/${guide.id}` as Route,
  subPages: 0,
  current: index === 0,
}));

export const Guides: Story = {
  render: () => <HelpGuidesBar guides={guides} order={order} others={[]} />,
};
