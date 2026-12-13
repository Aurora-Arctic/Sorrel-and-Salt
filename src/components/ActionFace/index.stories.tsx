import type { Meta } from '@storybook/nextjs-vite';
import { StatesGrid } from '../../../.storybook/states-grid';
import ActionFace, { ButtonFace } from '.';
import type { Story } from '../types';

const meta = {
  title: 'Feedback / Action Face',
} satisfies Meta;
export default meta;

export const States: Story = {
  render: () => (
    <StatesGrid
      cell="14rem"
      states={{
        'Add Action': <ActionFace>Add Ingredient</ActionFace>,
        'Button As Span': <ButtonFace>Generate</ButtonFace>,
        'Button As Link': <ButtonFace link>New Invitation</ButtonFace>,
      }}
    />
  ),
};
