import type { Meta } from '@storybook/nextjs-vite';
import { ShellFrame } from '../../../.storybook/shell-frame';
import Backdrop from '../Backdrop';
import NotAuthorized from '.';
import type { Story } from '../types';

const meta = {
  title: 'Pages / Not Authorized',
} satisfies Meta;
export default meta;

export const Default: Story = {
  render: () => (
    <>
      <ShellFrame area="none" open="/keepers" workspaces={[]} viewer={{ canCreate: false }}>
        <NotAuthorized />
      </ShellFrame>
      <Backdrop />
    </>
  ),
};
