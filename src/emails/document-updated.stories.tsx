import type { Meta } from '@storybook/nextjs-vite';
import EmailPreview, { WORKSHOP_ORIGIN } from '../../.storybook/EmailPreview';
import { documentUpdatedMessage } from './document-updated';
import type { Story } from './types';

const meta = {
  title: 'Emails / Document Updated',
} satisfies Meta;
export default meta;

const message = () =>
  documentUpdatedMessage({
    to: 'someone@example.com',
    url: `${WORKSHOP_ORIGIN}/terms`,
    origin: WORKSHOP_ORIGIN,
    documents: [
      {
        title: 'Terms of Use',
        summary: 'We now keep sign-in records for ninety days.',
        url: `${WORKSHOP_ORIGIN}/terms`,
      },
      {
        title: 'Privacy Policy',
        summary: 'We name the mail provider that sends our email.',
        url: `${WORKSHOP_ORIGIN}/privacy`,
      },
    ],
    asksAgreement: true,
  });

export const Default: Story = {
  render: () => <EmailPreview message={message} />,
};
