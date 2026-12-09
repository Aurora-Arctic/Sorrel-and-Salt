import type { Meta } from '@storybook/nextjs-vite';
import EmailPreview, { WORKSHOP_ORIGIN } from '../../.storybook/EmailPreview';
import { supportReplyNoticeMessage } from './support-reply-notice';
import type { Story } from './types';

const meta = {
  title: 'Emails / Support Reply Notice',
} satisfies Meta;
export default meta;

const notice = () =>
  supportReplyNoticeMessage({
    to: 'someone@example.com',
    url: `${WORKSHOP_ORIGIN}/account/support?request=00000000-0000-4000-8000-000000000000`,
    requestSubject: 'The jar will not open',
    origin: WORKSHOP_ORIGIN,
  });

export const Default: Story = {
  render: () => <EmailPreview message={notice} />,
};
