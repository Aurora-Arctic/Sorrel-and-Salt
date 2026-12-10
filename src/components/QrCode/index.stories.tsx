import type { Meta } from '@storybook/nextjs-vite';
import { StatesGrid } from '../../../.storybook/states-grid';
import QrCode from '.';
import type { Story } from '../types';

const meta = {
  title: 'Account / Qr Code',
} satisfies Meta;
export default meta;

export const States: Story = {
  render: () => (
    <StatesGrid
      cell="14rem"
      states={{
        'Authenticator Link': (
          <QrCode
            value="otpauth://totp/Sorrel%20%26%20Salt:testwort%40example.test?secret=JBSWY3DPEHPK3PXP&issuer=Sorrel%20%26%20Salt"
            label="QR code for your authenticator app"
            className="two-factor__qr"
          />
        ),
        'Short Value': (
          <QrCode
            value="https://example.test/testwort"
            label="QR code for a short address"
            className="two-factor__qr"
          />
        ),
      }}
    />
  ),
};
