import type { Meta } from '@storybook/nextjs-vite';
import EmailPreview, { WORKSHOP_ORIGIN } from '../../.storybook/EmailPreview';
import { resetPasswordMessage } from './reset-password';
import type { Story } from './types';

const meta = {
  title: 'Emails / Reset Password',
} satisfies Meta;
export default meta;

const message = () =>
  resetPasswordMessage({
    to: 'someone@example.com',
    url: 'https://sorrelandsalt.com/api/auth/reset-password/example?callbackURL=%2Freset-password',
    origin: WORKSHOP_ORIGIN,
  });

export const Default: Story = { render: () => <EmailPreview message={message} /> };
