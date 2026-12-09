import type { Meta } from '@storybook/nextjs-vite';
import EmailPreview, { WORKSHOP_ORIGIN } from '../../.storybook/EmailPreview';
import { supportEmailReplyMessage } from './support-email-reply';
import type { Story } from './types';

const meta = {
  title: 'Emails / Support Email Reply',
} satisfies Meta;
export default meta;

const message = () =>
  supportEmailReplyMessage({
    to: 'someone@example.com',
    url: `${WORKSHOP_ORIGIN}/support`,
    origin: WORKSHOP_ORIGIN,
    requestSubject: 'Recovery link',
  });

export const Default: Story = {
  render: () => <EmailPreview message={message} />,
};
