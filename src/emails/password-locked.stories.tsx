import type { Meta } from '@storybook/nextjs-vite';
import EmailPreview, { WORKSHOP_ORIGIN } from '../../.storybook/EmailPreview';
import { passwordLockedMessage } from './password-locked';
import type { Story } from './types';

const meta = {
  title: 'Emails / Password Locked',
} satisfies Meta;
export default meta;

const message = () =>
  passwordLockedMessage({
    to: 'someone@example.com',
    url: 'https://sorrelandsalt.com/api/auth/reset-password/example?callbackURL=%2Freset-password',
    minutes: 15,
    origin: WORKSHOP_ORIGIN,
  });

export const Default: Story = { render: () => <EmailPreview message={message} /> };
