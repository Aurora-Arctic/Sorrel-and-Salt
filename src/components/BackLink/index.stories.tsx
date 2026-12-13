import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { StatesGrid } from '../../../.storybook/states-grid';
import { BackTo } from '.';

const meta = {
  title: 'Navigation / Back Link',
} satisfies Meta;
export default meta;

export const States: StoryObj<{ onClick: () => void }> = {
  args: { onClick: fn() },
  render: ({ onClick }) => (
    <StatesGrid
      cell="18rem"
      states={{
        Default: <BackTo href="/compendium" label="Compendium" />,
        'With Children': (
          <BackTo href="/compendium" label="Compendium" onClick={onClick}>
            (Testwort)
          </BackTo>
        ),
      }}
    />
  ),
};
