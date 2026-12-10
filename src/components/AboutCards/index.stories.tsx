import type { Meta } from '@storybook/nextjs-vite';
import { StatesGrid } from '../../../.storybook/states-grid';
import { BookIcon, CauldronIcon } from '../IconTip';
import AboutCards from '.';
import type { Story } from '../types';

const meta = {
  title: 'Pages / About Cards',
  component: AboutCards,
} satisfies Meta<typeof AboutCards>;
export default meta;

const WITH_KICKER = [
  {
    kicker: 'The Testwort',
    heading: 'What Is Fixed',
    text: 'The fixture reference.',
    icon: <BookIcon />,
    accent: 'accent',
  },
  {
    kicker: 'Fixture Stock',
    heading: 'What Is Made',
    text: 'The fixture spells.',
    icon: <CauldronIcon />,
    accent: 'clay',
  },
];

const WITHOUT_KICKER = [
  { heading: 'Testwort Steward', text: 'The fixture steward.', icon: <BookIcon /> },
  { heading: 'Testwort Observer', text: 'The fixture observer.' },
];

export const States: Story = {
  render: () => (
    <StatesGrid
      cell="22rem"
      states={{
        'Pillars With Kicker, Quiet': (
          <AboutCards block="about-pillars" cards={WITH_KICKER} quiet />
        ),
        'Roles Without Kicker': <AboutCards block="about-roles" cards={WITHOUT_KICKER} />,
      }}
    />
  ),
};
