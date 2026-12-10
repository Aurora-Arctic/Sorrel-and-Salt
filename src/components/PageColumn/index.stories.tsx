import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import PageHeader from '../PageHeader';
import PageColumn from '.';

// Drawn as a `div` so the story holds no second `main` landmark.
const meta = {
  title: 'Layout / Page Column',
  component: PageColumn,
  args: { as: 'div' },
} satisfies Meta<typeof PageColumn>;
export default meta;

export const Default: StoryObj<typeof meta> = {
  args: {
    children: (
      <>
        <PageHeader title="Compendium" />
        <p>The wide column the lists stand in.</p>
      </>
    ),
  },
};
