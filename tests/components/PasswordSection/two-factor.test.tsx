import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TwoFactorSettings, {
  PASSWORD_SIGN_IN_PAUSED_MESSAGE,
  WRONG_PASSWORD,
} from '@/components/PasswordSection/two-factor';
import type { SignInWays } from '@/components/ConfirmIdentity/types';
import { WRONG_CODE } from '@/lib/auth-messages';
import { renderWithQuery } from '../../support/render-with-query';

// The two-factor switch on the account page (@story-75). Better Auth's client is mocked at the three calls it makes;
// tests/db/two-factor.test.ts proves what the server does with each.
const enable = vi.fn();
const disable = vi.fn();
const verifyTotp = vi.fn();
// The Confirm It's You check's passkey way, for a session too old to turn two-factor off.
const signInPasskey = vi.fn();
vi.mock('@/lib/auth-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth-client')>()),
  twoFactor: {
    enable: (...args: unknown[]) => enable(...args),
    disable: (...args: unknown[]) => disable(...args),
    verifyTotp: (...args: unknown[]) => verifyTotp(...args),
  },
  signIn: {
    passkey: (...args: unknown[]) => signInPasskey(...args),
    email: vi.fn(),
    social: vi.fn(),
  },
  // The print sheet names the account; the session hook would otherwise fetch from a server the test has none of.
  useSession: () => ({ data: { user: { email: EMAIL } } }),
}));

const EMAIL = 'someone@two-factor.test';
const PASSWORD = 'Testwort hums along the hedge';
const SECRET = 'JBSWY3DPEHPK3PXP';
const TOTP_URI = `otpauth://totp/Sorrel%20%26%20Salt:someone%40two-factor.test?secret=${SECRET}&issuer=Sorrel%20%26%20Salt&digits=6&period=30`;
const BACKUP_CODES = ['aaaaa-11111', 'bbbbb-22222', 'ccccc-33333'];

function renderSection(
  twoFactorEnabled: boolean,
  session: { fresh?: boolean; ways?: SignInWays } = {},
) {
  return renderWithQuery(
    <section aria-labelledby="two-factor-heading">
      <h2 id="two-factor-heading">Two-Factor Sign-In</h2>
      <TwoFactorSettings enabled={twoFactorEnabled} {...session} />
    </section>,
  );
}

const press = (element: Element) =>
  act(async () => {
    fireEvent.click(element);
  });

const twoFactorRegion = () => screen.getByRole('region', { name: 'Two-Factor Sign-In' });
const field = (label: string) =>
  within(twoFactorRegion()).getByLabelText(new RegExp(`^${label}`), { selector: 'input' });
const typeInField = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const button = (name: string) => within(twoFactorRegion()).getByRole('button', { name });
const isOn = () =>
  within(twoFactorRegion()).queryByRole('button', { name: 'Turn Off Two-Factor' }) !== null;
const isOff = () =>
  within(twoFactorRegion()).queryByRole('button', { name: 'Turn On Two-Factor' }) !== null;

async function startEnrolment() {
  enable.mockResolvedValue({ data: { totpURI: TOTP_URI, backupCodes: BACKUP_CODES }, error: null });
  renderSection(false);
  typeInField('Confirm Your Password', PASSWORD);
  await press(button('Turn On Two-Factor'));
}

describe('TwoFactorSettings', () => {
  afterEach(() => {
    enable.mockReset();
    disable.mockReset();
    verifyTotp.mockReset();
  });

  it('asks for the password before turning on, and keeps the button disabled until it is typed', async () => {
    renderSection(false);

    expect(button('Turn On Two-Factor')).toBeDisabled();
    typeInField('Confirm Your Password', PASSWORD);
    expect(button('Turn On Two-Factor')).toBeEnabled();
  });

  it('confirms with the current password, then takes the app’s code as a one-time code', async () => {
    enable.mockResolvedValue({
      data: { totpURI: TOTP_URI, backupCodes: BACKUP_CODES },
      error: null,
    });
    renderSection(false);
    expect(field('Confirm Your Password')).toHaveAttribute('autocomplete', 'current-password');

    typeInField('Confirm Your Password', PASSWORD);
    await press(button('Turn On Two-Factor'));

    expect(field('Code From Your App')).toHaveAttribute('autocomplete', 'one-time-code');
  });

  it('shows the QR code, the key and the backup codes, and is not on until a code is confirmed', async () => {
    await startEnrolment();

    expect(enable).toHaveBeenCalledWith({ password: PASSWORD });
    expect(within(twoFactorRegion()).getByRole('img', { name: /QR code/ })).toBeInTheDocument();
    expect(within(twoFactorRegion()).getByText('JBSW Y3DP EHPK 3PXP')).toBeInTheDocument();
    const codes = within(twoFactorRegion()).getByRole('list', { name: 'Backup Codes' });
    expect(
      within(codes)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(BACKUP_CODES);
    expect(verifyTotp).not.toHaveBeenCalled();
    expect(isOn()).toBe(false);
  });

  it('turns on with a code from the app once the codes are saved, and no longer shows the codes', async () => {
    verifyTotp.mockResolvedValue({ data: {}, error: null });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    await startEnrolment();
    await press(button('Copy'));

    typeInField('Code From Your App', '123 456');
    await press(button('Confirm and Turn On'));

    expect(verifyTotp).toHaveBeenCalledWith({ code: '123456' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(isOn()).toBe(true);
    expect(within(twoFactorRegion()).queryByText('JBSW Y3DP EHPK 3PXP')).not.toBeInTheDocument();
    expect(
      within(twoFactorRegion()).queryByRole('list', { name: 'Backup Codes' }),
    ).not.toBeInTheDocument();
  });

  it('warns before turning on with the codes unsaved, and turns on only when told to', async () => {
    verifyTotp.mockResolvedValue({ data: {}, error: null });
    await startEnrolment();
    typeInField('Code From Your App', '123456');

    await press(button('Confirm and Turn On'));

    const dialog = screen.getByRole('dialog', { name: 'Turn On Without Saving Your Codes?' });
    expect(verifyTotp).not.toHaveBeenCalled();
    expect(isOn()).toBe(false);

    await press(within(dialog).getByRole('button', { name: 'Turn On' }));

    expect(verifyTotp).toHaveBeenCalledWith({ code: '123456' });
    expect(isOn()).toBe(true);
  });

  it('goes back to the codes, still unconfirmed, when the warning is answered Go Back', async () => {
    await startEnrolment();
    typeInField('Code From Your App', '123456');
    await press(button('Confirm and Turn On'));

    await press(within(screen.getByRole('dialog')).getByRole('button', { name: 'Go Back' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(verifyTotp).not.toHaveBeenCalled();
    expect(within(twoFactorRegion()).getByRole('list', { name: 'Backup Codes' })).toBeVisible();
  });

  it('says a wrong code with the field and stays off', async () => {
    verifyTotp.mockResolvedValue({ data: null, error: { status: 401, code: 'INVALID_CODE' } });
    await startEnrolment();
    await press(button('Download'));

    typeInField('Code From Your App', '000000');
    await press(button('Confirm and Turn On'));

    expect(field('Code From Your App')).toHaveAccessibleDescription(
      expect.stringContaining(WRONG_CODE),
    );
    expect(isOn()).toBe(false);
  });

  it('says a wrong password with the field when turning on', async () => {
    enable.mockResolvedValue({ data: null, error: { status: 400, code: 'INVALID_PASSWORD' } });
    renderSection(false);

    typeInField('Confirm Your Password', 'Testwort guesses wrongly');
    await press(button('Turn On Two-Factor'));

    expect(field('Confirm Your Password')).toHaveAccessibleDescription(
      expect.stringContaining(WRONG_PASSWORD),
    );
  });

  it.each([
    ['turning on', false, enable, 'Turn On Two-Factor'],
    ['turning off', true, disable, 'Turn Off Two-Factor'],
  ] as const)(
    'says password sign-in is paused, not that the password is wrong, when %s during a lock',
    async (_name, startsOn, call, action) => {
      call.mockResolvedValue({
        data: null,
        error: { status: 400, code: 'PASSWORD_SIGN_IN_PAUSED' },
      });
      renderSection(startsOn);

      typeInField('Confirm Your Password', PASSWORD);
      await press(button(action));

      expect(call).toHaveBeenCalledWith({ password: PASSWORD });
      const described = (field('Confirm Your Password').getAttribute('aria-describedby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ');
      const alert = within(twoFactorRegion()).queryByRole('alert')?.textContent ?? '';
      expect(described + alert).toContain(PASSWORD_SIGN_IN_PAUSED_MESSAGE);
      expect(described + alert).not.toContain(WRONG_PASSWORD);
    },
  );

  describe('saving the backup codes', () => {
    const EXPECTED = BACKUP_CODES.join('\n');

    it('copies the codes one per line', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      await startEnrolment();

      await press(button('Copy'));

      expect(writeText).toHaveBeenCalledWith(EXPECTED);
    });

    it('downloads the codes one per line as a text file', async () => {
      const blobs: Blob[] = [];
      URL.createObjectURL = vi.fn((blob: Blob) => (blobs.push(blob), 'blob:codes'));
      URL.revokeObjectURL = vi.fn();
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      await startEnrolment();

      await press(button('Download'));

      expect(click).toHaveBeenCalledOnce();
      expect(blobs).toHaveLength(1);
      expect(await blobs[0].text()).toBe(EXPECTED);
      click.mockRestore();
    });

    it('keeps the download link alive after the click so the browser can read it', async () => {
      URL.createObjectURL = vi.fn(() => 'blob:codes');
      const revoke = vi.fn();
      URL.revokeObjectURL = revoke;
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      await startEnrolment();

      await press(button('Download'));

      expect(click).toHaveBeenCalledOnce();
      expect(revoke).not.toHaveBeenCalled();
      click.mockRestore();
    });

    it('prints the codes one per line', async () => {
      const print = vi.fn();
      const page = document.implementation.createHTMLDocument('');
      const open = vi.spyOn(window, 'open').mockReturnValue({
        document: page,
        print,
        focus: vi.fn(),
        close: vi.fn(),
      } as unknown as Window);
      await startEnrolment();

      await press(button('Print'));

      expect(print).toHaveBeenCalledOnce();
      const printed = [...page.body.querySelectorAll('li')].map((item) => item.textContent);
      expect(printed.join('\n')).toBe(EXPECTED);
      expect(page.body.textContent).toContain(EMAIL);
      open.mockRestore();
    });
  });

  it('turns off with the password', async () => {
    disable.mockResolvedValue({ data: { status: true }, error: null });
    renderSection(true);
    expect(isOn()).toBe(true);

    typeInField('Confirm Your Password', PASSWORD);
    await press(button('Turn Off Two-Factor'));

    expect(disable).toHaveBeenCalledWith({ password: PASSWORD });
    expect(isOff()).toBe(true);
  });

  it('stays on when the password to turn it off is wrong', async () => {
    disable.mockResolvedValue({ data: null, error: { status: 400, code: 'INVALID_PASSWORD' } });
    renderSection(true);

    typeInField('Confirm Your Password', 'Testwort guesses wrongly');
    await press(button('Turn Off Two-Factor'));

    expect(field('Confirm Your Password')).toHaveAccessibleDescription(
      expect.stringContaining(WRONG_PASSWORD),
    );
    expect(isOn()).toBe(true);
  });

  // Better Auth refuses to turn two-factor off from a session older than its `freshAge`, a day; the Confirm It's You
  // check makes a fresh one on the page, and turning off carries on once it is passed.
  describe('on a session over a day old', () => {
    // An account holding a passkey and a password, whose session is over a day old.
    const STALE = {
      fresh: false,
      ways: { passkeys: 1, password: true, providers: [] } as SignInWays,
    };
    const check = () => screen.queryByRole('dialog', { name: "Confirm It's You" });

    afterEach(() => signInPasskey.mockReset());

    it("opens the Confirm It's You check at Turn Off, turning nothing off yet", async () => {
      renderSection(true, STALE);

      typeInField('Confirm Your Password', PASSWORD);
      await press(button('Turn Off Two-Factor'));

      expect(await screen.findByRole('dialog', { name: "Confirm It's You" })).toBeVisible();
      expect(within(check()!).getByRole('button', { name: 'Use a Passkey' })).toBeVisible();
      expect(disable).not.toHaveBeenCalled();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('turns off with the typed password once the check is passed, with no second press', async () => {
      signInPasskey.mockResolvedValue({ data: { session: {} }, error: null });
      disable.mockResolvedValue({ data: { status: true }, error: null });
      renderSection(true, STALE);
      typeInField('Confirm Your Password', PASSWORD);
      await press(button('Turn Off Two-Factor'));

      await press(await screen.findByRole('button', { name: 'Use a Passkey' }));

      expect(signInPasskey).toHaveBeenCalledTimes(1);
      expect(disable).toHaveBeenCalledTimes(1);
      expect(disable).toHaveBeenCalledWith({ password: PASSWORD });
      expect(check()).toBeNull();
      expect(isOff()).toBe(true);
    });

    it('stays on when the check is closed unpassed', async () => {
      renderSection(true, STALE);
      typeInField('Confirm Your Password', PASSWORD);
      await press(button('Turn Off Two-Factor'));
      const dialog = await screen.findByRole('dialog', { name: "Confirm It's You" });

      await act(async () => {
        fireEvent(dialog, new Event('cancel', { cancelable: true }));
      });

      expect(check()).toBeNull();
      expect(disable).not.toHaveBeenCalled();
      expect(isOn()).toBe(true);
    });
  });

  it('turns off on a session under a day old with no check', async () => {
    disable.mockResolvedValue({ data: { status: true }, error: null });
    renderSection(true, { fresh: true, ways: { passkeys: 1, password: true, providers: [] } });

    typeInField('Confirm Your Password', PASSWORD);
    await press(button('Turn Off Two-Factor'));

    expect(disable).toHaveBeenCalledWith({ password: PASSWORD });
    expect(isOff()).toBe(true);
    expect(screen.queryByRole('dialog', { name: "Confirm It's You" })).toBeNull();
    expect(signInPasskey).not.toHaveBeenCalled();
  });

  it('opens the check when the server refuses because the session aged while the page was open, then turns off', async () => {
    // The page was drawn on a session under a day old; by the press it is over.
    disable
      .mockResolvedValueOnce({ data: null, error: { status: 403, code: 'SESSION_NOT_FRESH' } })
      .mockResolvedValueOnce({ data: { status: true }, error: null });
    signInPasskey.mockResolvedValue({ data: { session: {} }, error: null });
    renderSection(true, { fresh: true, ways: { passkeys: 1, password: true, providers: [] } });

    typeInField('Confirm Your Password', PASSWORD);
    await press(button('Turn Off Two-Factor'));

    const dialog = await screen.findByRole('dialog', { name: "Confirm It's You" });
    expect(dialog).toBeVisible();
    expect(disable).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();

    await press(within(dialog).getByRole('button', { name: 'Use a Passkey' }));

    expect(disable).toHaveBeenCalledTimes(2);
    expect(disable).toHaveBeenLastCalledWith({ password: PASSWORD });
    expect(isOff()).toBe(true);
  });
});
