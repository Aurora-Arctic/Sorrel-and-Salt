import type { Meta } from '@storybook/nextjs-vite';
import EmailPreview, { WORKSHOP_ORIGIN } from '../../.storybook/EmailPreview';
import { supportClosingSoonMessage } from './support-closing-soon';
import type { Story } from './types';

const meta = {
  title: 'Emails / Support Closing Soon',
} satisfies Meta;
export default meta;

const message = () =>
  supportClosingSoonMessage({
    to: 'someone@example.com',
    url: `${WORKSHOP_ORIGIN}/support`,
    origin: WORKSHOP_ORIGIN,
    requestSubject: 'The jar will not open',
    signedOut: true,
    timeLeftMs: 2 * 24 * 60 * 60 * 1000,
  });

export const Default: Story = {
  render: () => <EmailPreview message={message} />,
};
