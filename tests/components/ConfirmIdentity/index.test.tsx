import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { type ReactElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StatusRegionProvider } from '@/components/ClickFeedback/status-region';
import ConfirmIdentity from '@/components/ConfirmIdentity';
import type { SignInWays } from '@/components/ConfirmIdentity/types';

// The Confirm It's You check: one of the account's own ways in, passed on the page. Better Auth's client is mocked at
// the calls the check makes, so each test sets the server's answer; tests/db/two-factor.test.ts and the passkey
// stories prove the server gives it.
const signInPasskey = vi.fn();
const signInEmail = vi.fn();
const signInSocial = vi.fn();
const verifyTotp = vi.fn();
const verifyBackupCode = vi.fn();
vi.mock('@/lib/auth-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth-client')>()),
  signIn: {
    passkey: (...args: unknown[]) => signInPasskey(...args),
    email: (...args: unknown[]) => signInEmail(...args),
    social: (...args: unknown[]) => signInSocial(...args),
  },
  twoFactor: {
    verifyTotp: (...args: unknown[]) => verifyTotp(...args),
    verifyBackupCode: (...args: unknown[]) => verifyBackupCode(...args),
  },
  useSession: () => ({ data: { user: { email: ADDRESS } } }),
}));

const ADDRESS = 'testwort@confirm-identity.test';
const PASSWORD = 'Testwort hums along the hedge';
const EVERY_WAY: SignInWays = { passkeys: 2, password: true, providers: ['google'] };

const assign = vi.fn();
const onConfirmed = vi.fn();
const onClose = vi.fn();

beforeEach(() => {
  vi.stubGlobal('location', { assign });
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const mock of [
    signInPasskey,
    signInEmail,
    signInSocial,
    verifyTotp,
    verifyBackupCode,
    assign,
    onConfirmed,
    onClose,
  ])
    mock.mockReset();
});

const renderOnPage = (ui: ReactElement) =>
  render(<StatusRegionProvider>{ui}</StatusRegionProvider>);

const openCheck = (ways: SignInWays = EVERY_WAY) =>
  renderOnPage(<ConfirmIdentity ways={ways} onConfirmed={onConfirmed} onClose={onClose} />);

const press = (element: Element) =>
  act(async () => {
    fireEvent.click(element);
  });

const check = () => screen.getByRole('dialog', { name: "Confirm It's You" });
const inCheck = () => within(check());
const passwordField = () => inCheck().getByLabelText(/^Password/, { selector: 'input' });
const codeField = () => inCheck().getByLabelText(/^Code From Your App/, { selector: 'input' });

async function typePassword(value = PASSWORD) {
  await act(async () => {
    fireEvent.change(passwordField(), { target: { value } });
  });
  await press(inCheck().getByRole('button', { name: 'Confirm' }));
}

describe('ConfirmIdentity, the ways it offers', () => {
  it("offers each of the account's own ways in: a passkey, its password and its linked providers", async () => {
    openCheck();

    expect(await screen.findByRole('dialog', { name: "Confirm It's You" })).toBeVisible();
    expect(inCheck().getByRole('button', { name: 'Use a Passkey' })).toBeVisible();
    expect(passwordField()).toHaveAttribute('autocomplete', 'current-password');
    expect(inCheck().getByRole('button', { name: 'Continue with Google' })).toBeVisible();
    // A provider the site offers but the account has not linked is no way into this account.
    expect(inCheck().queryByRole('button', { name: 'Continue with Discord' })).toBeNull();
    expect(inCheck().queryByRole('button', { name: 'Continue with Microsoft' })).toBeNull();
  });

  it('offers no passkey and no password to an account that holds neither, and asks for no address', async () => {
    openCheck({ passkeys: 0, password: false, providers: ['discord'] });

    expect(await screen.findByRole('dialog', { name: "Confirm It's You" })).toBeVisible();
    expect(inCheck().getByRole('button', { name: 'Continue with Discord' })).toBeVisible();
    expect(inCheck().queryByRole('button', { name: 'Use a Passkey' })).toBeNull();
    expect(inCheck().queryByLabelText(/^Password/)).toBeNull();
    expect(inCheck().queryByRole('button', { name: 'Continue with Google' })).toBeNull();
    // The check confirms the account already signed in: it never asks which account.
    expect(inCheck().queryByLabelText(/^Email Address/)).toBeNull();
  });
});

describe('ConfirmIdentity, passing by a passkey', () => {
  it('confirms once the passkey prompt answers, without leaving the page', async () => {
    signInPasskey.mockResolvedValue({ data: { session: {} }, error: null });
    openCheck();

    await press(await screen.findByRole('button', { name: 'Use a Passkey' }));

    expect(signInPasskey).toHaveBeenCalledTimes(1);
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
  });

  it('stays open and confirms nothing when the passkey prompt is refused', async () => {
    signInPasskey.mockResolvedValue({ data: null, error: { status: 400, code: 'AUTH_CANCELLED' } });
    openCheck();

    await press(await screen.findByRole('button', { name: 'Use a Passkey' }));

    expect(signInPasskey).toHaveBeenCalledTimes(1);
    expect(onConfirmed).not.toHaveBeenCalled();
    expect(check()).toBeVisible();
  });
});

describe('ConfirmIdentity, passing by the password', () => {
  it("checks the password against the signed-in account's own address and confirms", async () => {
    signInEmail.mockResolvedValue({ data: { token: 't', user: {} }, error: null });
    openCheck();
    await screen.findByRole('dialog', { name: "Confirm It's You" });

    await typePassword();

    expect(signInEmail).toHaveBeenCalledWith(
      expect.objectContaining({ email: ADDRESS, password: PASSWORD }),
    );
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
  });

  it('refuses a wrong password inside the check, which stays open', async () => {
    signInEmail.mockResolvedValue({
      data: null,
      error: { status: 401, code: 'INVALID_EMAIL_OR_PASSWORD' },
    });
    openCheck();
    await screen.findByRole('dialog', { name: "Confirm It's You" });

    await typePassword('not the password at all');

    expect(signInEmail).toHaveBeenCalledTimes(1);
    expect(onConfirmed).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(check()).toBeVisible();
    expect(passwordField()).toHaveAttribute('aria-invalid', 'true');
    expect(passwordField()).toHaveFocus();
  });

  it('asks for the two-factor code inside the check, and confirms once the code is right', async () => {
    signInEmail.mockResolvedValue({
      data: { twoFactorRedirect: true, twoFactorMethods: ['totp'] },
      error: null,
    });
    verifyTotp.mockResolvedValue({ data: { token: 't' }, error: null });
    openCheck();
    await screen.findByRole('dialog', { name: "Confirm It's You" });

    await typePassword();

    // The password alone passes nothing while two-factor is on.
    expect(onConfirmed).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.change(codeField(), { target: { value: '123456' } });
    });
    await press(inCheck().getByRole('button', { name: 'Verify' }));

    expect(verifyTotp).toHaveBeenCalledWith(expect.objectContaining({ code: '123456' }));
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
  });

  it('refuses a wrong two-factor code inside the check, which stays open', async () => {
    signInEmail.mockResolvedValue({
      data: { twoFactorRedirect: true, twoFactorMethods: ['totp'] },
      error: null,
    });
    verifyTotp.mockResolvedValue({ data: null, error: { status: 401, code: 'INVALID_CODE' } });
    openCheck();
    await screen.findByRole('dialog', { name: "Confirm It's You" });
    await typePassword();

    await act(async () => {
      fireEvent.change(codeField(), { target: { value: '654321' } });
    });
    await press(inCheck().getByRole('button', { name: 'Verify' }));

    expect(verifyTotp).toHaveBeenCalledTimes(1);
    expect(onConfirmed).not.toHaveBeenCalled();
    expect(check()).toBeVisible();
    expect(codeField()).toHaveAttribute('aria-invalid', 'true');
  });
});

// With two-factor on, Better Auth's password sign-in ends the session before it asks for the code, so closing the
// check at the code step signs the member out; a passkey or a provider never asks for a code.
describe('ConfirmIdentity, on an account with two-factor on', () => {
  const precedes = (first: Element, second: Element) =>
    Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
  // The warning is the password field's description, so it is read with the field, and it stands before it.
  const describers = (field: Element) =>
    (field.getAttribute('aria-describedby') ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null);

  it('offers the passkey and the providers before the password, and warns before the password', async () => {
    openCheck({ ...EVERY_WAY, twoFactor: true });
    await screen.findByRole('dialog', { name: "Confirm It's You" });

    const password = passwordField();
    expect(precedes(inCheck().getByRole('button', { name: 'Use a Passkey' }), password)).toBe(true);
    expect(
      precedes(inCheck().getByRole('button', { name: 'Continue with Google' }), password),
    ).toBe(true);
    expect(password).toHaveAccessibleDescription();
    const warning = describers(password);
    expect(warning.length).toBeGreaterThan(0);
    for (const element of warning) {
      expect(check()).toContainElement(element);
      expect(precedes(element, password)).toBe(true);
    }
  });

  it('offers the password alone, with the warning, to an account with no passkey and no provider', async () => {
    openCheck({ passkeys: 0, password: true, providers: [], twoFactor: true });
    await screen.findByRole('dialog', { name: "Confirm It's You" });

    const password = passwordField();
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    expect(inCheck().queryByRole('button', { name: 'Use a Passkey' })).toBeNull();
    expect(inCheck().queryByRole('button', { name: /^Continue with/ })).toBeNull();
    expect(password).toHaveAccessibleDescription();
    const warning = describers(password);
    expect(warning.length).toBeGreaterThan(0);
    for (const element of warning) expect(precedes(element, password)).toBe(true);
  });

  it('keeps the passkey, the password and then the providers, with no warning, when two-factor is off', async () => {
    openCheck({ ...EVERY_WAY, twoFactor: false });
    await screen.findByRole('dialog', { name: "Confirm It's You" });

    const password = passwordField();
    expect(precedes(inCheck().getByRole('button', { name: 'Use a Passkey' }), password)).toBe(true);
    expect(
      precedes(password, inCheck().getByRole('button', { name: 'Continue with Google' })),
    ).toBe(true);
    expect(password).not.toHaveAccessibleDescription();
  });
});

describe('ConfirmIdentity, passing by a provider', () => {
  it("sends the member to the provider and back to the account page's Sign-In tab", async () => {
    signInSocial.mockResolvedValue({ data: { url: 'https://accounts.example/', redirect: true } });
    openCheck();

    await press(await screen.findByRole('button', { name: 'Continue with Google' }));

    expect(signInSocial).toHaveBeenCalledTimes(1);
    const [{ provider, callbackURL }] = signInSocial.mock.calls[0] as [
      { provider: string; callbackURL: string },
    ];
    expect(provider).toBe('google');
    expect(new URL(callbackURL, 'http://localhost').pathname).toBe('/account/sign-in');
    // The page is left: the section's action waits for the member's return on a fresh session.
    expect(onConfirmed).not.toHaveBeenCalled();
  });
});

describe('ConfirmIdentity, shared by any section', () => {
  // A section other than Password, opening the check for an action of its own.
  function AnotherSection() {
    const [asking, setAsking] = useState(false);
    const [done, setDone] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setAsking(true)}>
          Remove Something
        </button>
        <output aria-label="Removed">{done ? 'yes' : 'no'}</output>
        {asking && (
          <ConfirmIdentity
            ways={EVERY_WAY}
            onConfirmed={() => {
              setAsking(false);
              setDone(true);
            }}
            onClose={() => setAsking(false)}
          />
        )}
      </>
    );
  }

  it("carries on with that section's own action once the check is passed", async () => {
    signInPasskey.mockResolvedValue({ data: { session: {} }, error: null });
    renderOnPage(<AnotherSection />);
    expect(screen.getByRole('status', { name: 'Removed' })).toHaveTextContent('no');

    await press(screen.getByRole('button', { name: 'Remove Something' }));
    await press(await screen.findByRole('button', { name: 'Use a Passkey' }));

    expect(screen.getByRole('status', { name: 'Removed' })).toHaveTextContent('yes');
    expect(screen.queryByRole('dialog', { name: "Confirm It's You" })).toBeNull();
  });

  it("closes without the section's action when the member closes it", async () => {
    renderOnPage(<AnotherSection />);
    await press(screen.getByRole('button', { name: 'Remove Something' }));
    expect(await screen.findByRole('dialog', { name: "Confirm It's You" })).toBeVisible();

    await act(async () => {
      fireEvent(check(), new Event('cancel', { cancelable: true }));
    });

    expect(await screen.findByRole('button', { name: 'Remove Something' })).toBeVisible();
    await vi.waitFor(() =>
      expect(screen.queryByRole('dialog', { name: "Confirm It's You" })).toBeNull(),
    );
    expect(screen.getByRole('status', { name: 'Removed' })).toHaveTextContent('no');
    expect(signInPasskey).not.toHaveBeenCalled();
  });
});
