import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { StatusRegionProvider } from '@/components/ClickFeedback/status-region';
import SignInMethods from '@/components/SignInMethods';
import { GENERIC_LINK_ERROR, UNLINK_NOT_DONE } from '@/lib/sign-in';
import type { SignInWays } from '@/components/ConfirmIdentity/types';
import type { LinkedAccount, ProviderId } from '@/lib/types';

// Mocked wholesale, as in SignInPanel's test: a link assigns
// `window.location.href`, which happy-dom cannot follow.
const linkSocialMock = vi.fn();
const unlinkAccountMock = vi.fn();
const signInPasskeyMock = vi.fn();
vi.mock('@/lib/auth-client', () => ({
  linkSocial: (...args: unknown[]) => linkSocialMock(...args),
  unlinkAccount: (...args: unknown[]) => unlinkAccountMock(...args),
  // The Confirm It's You check's calls, for a session too old to remove a sign-in method.
  signIn: {
    passkey: (...args: unknown[]) => signInPasskeyMock(...args),
    email: vi.fn(),
    social: vi.fn(),
  },
  useSession: () => ({ data: { user: { id: 'u-methods', email: 'testwort@methods.test' } } }),
}));

const ALL: readonly ProviderId[] = ['discord', 'google', 'facebook', 'microsoft'];
const DISCORD: LinkedAccount = { id: 'a-discord', providerId: 'discord' };
const MICROSOFT: LinkedAccount = { id: 'a-microsoft', providerId: 'microsoft' };

// Each press awaited inside act: a failure lands in a promise, and its
// callout is placed in another (claude-docs/components/click-feedback.md).
const press = (element: Element) =>
  act(async () => {
    fireEvent.click(element);
  });

const renderOnPage = (ui: ReactElement) =>
  render(<StatusRegionProvider>{ui}</StatusRegionProvider>);

async function expectCalloutUnder(control: HTMLElement, sentence: string) {
  expect(await screen.findByRole('alert')).toHaveTextContent(sentence);
  expect(control).toHaveFocus();
  expect(control).not.toHaveAttribute('aria-busy');
  expect(control).toHaveAccessibleDescription(expect.stringContaining(sentence));
}

async function removeAndConfirm(control: HTMLElement) {
  await press(control);
  await press(
    within(screen.getByRole('dialog', { name: 'Remove Sign-In Method' })).getByRole('button', {
      name: 'Remove',
    }),
  );
}

function row(label: string): HTMLElement {
  const item = screen
    .getAllByRole('listitem')
    .find((candidate) => within(candidate).queryByText(label, { exact: true }));
  if (!item) throw new Error(`no row for ${label}`);
  return item;
}

describe('SignInMethods', () => {
  afterEach(() => {
    linkSocialMock.mockReset();
    unlinkAccountMock.mockReset();
    signInPasskeyMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('lists every shown roster provider, offering the ones not linked', () => {
    render(<SignInMethods passwordHeld passkeyCount={0} linked={[DISCORD]} configured={ALL} />);

    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(within(row('Discord')).queryByRole('button', { name: /^Add/ })).not.toBeInTheDocument();
    for (const label of ['Google', 'Microsoft']) {
      expect(within(row(label)).getByRole('button', { name: `Add ${label}` })).toBeInTheDocument();
    }
  });

  it('lists a held password and the passkeys, each linking to its section', () => {
    render(<SignInMethods passwordHeld passkeyCount={2} linked={[DISCORD]} configured={ALL} />);

    expect(within(row('Password')).getByText('Set')).toBeInTheDocument();
    expect(within(row('Password')).getByRole('link', { name: 'Manage Password' })).toHaveAttribute(
      'href',
      '/account/sign-in#password',
    );
    expect(within(row('Passkeys')).getByText('2 passkeys')).toBeInTheDocument();
    expect(within(row('Passkeys')).getByRole('link', { name: 'Manage Passkeys' })).toHaveAttribute(
      'href',
      '/account/sign-in#passkeys',
    );
  });

  it('says when no password is set and no passkey is added', () => {
    render(
      <SignInMethods passwordHeld={false} passkeyCount={0} linked={[DISCORD]} configured={ALL} />,
    );

    expect(within(row('Password')).getByText('Not Set')).toBeInTheDocument();
    expect(within(row('Password')).getByRole('link', { name: 'Set Password' })).toBeInTheDocument();
    expect(within(row('Passkeys')).getByText('None Added')).toBeInTheDocument();
  });

  it('starts a link with the provider, landing back on the Sign-In tab either way', async () => {
    render(<SignInMethods passwordHeld passkeyCount={0} linked={[DISCORD]} configured={ALL} />);

    await press(screen.getByRole('button', { name: 'Add Microsoft' }));

    expect(linkSocialMock).toHaveBeenCalledWith({
      provider: 'microsoft',
      callbackURL: '/account/sign-in',
      errorCallbackURL: '/account/sign-in?provider=microsoft',
    });
  });

  it("a failed link's error is in its provider's row", () => {
    render(
      <SignInMethods
        passwordHeld
        passkeyCount={0}
        linked={[DISCORD]}
        configured={ALL}
        error={{ providerId: 'microsoft', message: GENERIC_LINK_ERROR }}
      />,
    );

    expect(within(row('Microsoft')).getByRole('alert')).toBeVisible();
    expect(within(row('Google')).queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    ['refuses it before any redirect', () => Promise.resolve({ error: { status: 500 } })],
    ['cannot be reached', () => Promise.reject(new Error('offline'))],
  ])(
    'says the generic link sentence under Add when the link %s, freeing the button with the focus kept',
    async (_how, answer) => {
      linkSocialMock.mockImplementation(answer);
      render(<SignInMethods passwordHeld passkeyCount={0} linked={[DISCORD]} configured={ALL} />);
      const add = screen.getByRole('button', { name: 'Add Google' });
      add.focus();

      await press(add);

      await expectCalloutUnder(add, GENERIC_LINK_ERROR);
      expect(within(row('Google')).getByRole('alert')).toBeVisible();
    },
  );

  it('clears a failed link at the next press, and a passed-in error with it', async () => {
    linkSocialMock.mockResolvedValueOnce({ error: { status: 500 } });
    linkSocialMock.mockReturnValueOnce(new Promise(() => {}));
    render(
      <SignInMethods
        passwordHeld
        passkeyCount={0}
        linked={[DISCORD]}
        configured={ALL}
        error={{ providerId: 'microsoft', message: GENERIC_LINK_ERROR }}
      />,
    );
    const add = screen.getByRole('button', { name: 'Add Google' });
    add.focus();
    await press(add);
    expect(within(row('Google')).getByRole('alert')).toBeVisible();
    expect(within(row('Microsoft')).queryByRole('alert')).toBeNull();

    await press(add);

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Show the error/ })).toBeNull();
    expect(add).not.toHaveAccessibleDescription();
  });

  it('frees a link whose page is restored from the back-forward cache', async () => {
    linkSocialMock.mockResolvedValue({});
    render(<SignInMethods passwordHeld passkeyCount={0} linked={[DISCORD]} configured={ALL} />);

    fireEvent.click(screen.getByRole('button', { name: 'Add Google' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Adding Google' })).toHaveAttribute(
        'aria-busy',
        'true',
      ),
    );

    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Add Google' })).not.toHaveAttribute('aria-busy'),
    );
  });

  // aria-disabled rather than disabled keeps it in the tab order, as on /sign-in.
  it('greys out an unconfigured provider, keeping it reachable, and starts nothing', () => {
    render(
      <SignInMethods
        passwordHeld
        passkeyCount={0}
        linked={[DISCORD]}
        configured={['discord', 'google']}
      />,
    );

    const button = screen.getByRole('button', { name: 'Add Microsoft' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toBeDisabled();
    expect(button).toHaveAccessibleDescription(/\S/);

    fireEvent.click(button);
    expect(linkSocialMock).not.toHaveBeenCalled();
  });

  it('with one method left, its Remove is greyed and says why', () => {
    unlinkAccountMock.mockResolvedValue({ data: { status: true }, error: null });
    render(<SignInMethods passwordHeld passkeyCount={0} linked={[DISCORD]} configured={ALL} />);

    const remove = screen.getByRole('button', { name: 'Remove Discord' });
    expect(remove).toHaveAttribute('aria-disabled', 'true');
    expect(remove).toHaveAccessibleDescription(/\S/);
    fireEvent.click(remove);
    expect(unlinkAccountMock).not.toHaveBeenCalled();
  });

  it('asks before removing, naming the provider, and Cancel sends nothing', async () => {
    renderOnPage(
      <SignInMethods
        passwordHeld
        passkeyCount={0}
        linked={[DISCORD, MICROSOFT]}
        configured={ALL}
      />,
    );
    const remove = screen.getByRole('button', { name: 'Remove Microsoft' });
    remove.focus();

    await press(remove);

    const dialog = screen.getByRole('dialog', { name: 'Remove Sign-In Method' });
    expect(dialog).toHaveTextContent('Microsoft');
    expect(dialog).not.toHaveTextContent('Discord');
    expect(unlinkAccountMock).not.toHaveBeenCalled();
    await press(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(unlinkAccountMock).not.toHaveBeenCalled();
    expect(
      within(row('Microsoft')).getByRole('button', { name: 'Remove Microsoft' }),
    ).toHaveFocus();
  });

  it('offers Remove on each once two are linked, and removes by the account row id', async () => {
    unlinkAccountMock.mockResolvedValue({ data: { status: true }, error: null });
    renderOnPage(
      <SignInMethods
        passwordHeld
        passkeyCount={0}
        linked={[DISCORD, MICROSOFT]}
        configured={ALL}
      />,
    );
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();

    expect(screen.getByRole('button', { name: 'Remove Discord' })).toBeInTheDocument();
    await removeAndConfirm(screen.getByRole('button', { name: 'Remove Microsoft' }));

    expect(unlinkAccountMock).toHaveBeenCalledWith({ accountId: 'a-microsoft' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(screen.getByRole('status')).not.toBeEmptyDOMElement());
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(within(row('Microsoft')).getByRole('button', { name: 'Add Microsoft' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Remove Discord' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('marks a removal busy while it is in flight, then frees the list', async () => {
    let finish: (value: unknown) => void = () => {};
    unlinkAccountMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderOnPage(
      <SignInMethods
        passwordHeld
        passkeyCount={0}
        linked={[DISCORD, MICROSOFT]}
        configured={ALL}
      />,
    );
    const remove = screen.getByRole('button', { name: 'Remove Microsoft' });
    remove.focus();

    await removeAndConfirm(remove);

    const dialog = screen.getByRole('dialog', { name: 'Remove Sign-In Method' });
    const confirm = within(dialog).getByRole('button', { name: /^Remov/ });
    expect(confirm).toHaveAttribute('aria-busy', 'true');
    await press(confirm);
    expect(unlinkAccountMock).toHaveBeenCalledTimes(1);
    expect(remove).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: 'Remove Discord', hidden: true })).toBeDisabled();
    await act(async () => finish({ data: { status: true }, error: null }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Microsoft'));
    expect(screen.getByRole('button', { name: 'Add Microsoft' })).not.toHaveAttribute('aria-busy');
  });

  it('maps a refused removal to a sentence of its own and keeps the provider', async () => {
    // Two tabs can race the last method away; the page offered Remove while two were linked.
    unlinkAccountMock.mockResolvedValue({
      data: null,
      error: { status: 400, code: 'FAILED_TO_UNLINK_LAST_ACCOUNT' },
    });
    renderOnPage(
      <SignInMethods
        passwordHeld
        passkeyCount={0}
        linked={[DISCORD, MICROSOFT]}
        configured={ALL}
      />,
    );
    const remove = screen.getByRole('button', { name: 'Remove Microsoft' });
    remove.focus();

    await removeAndConfirm(remove);

    expect(screen.queryByRole('dialog')).toBeNull();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/\S/);
    expect(alert).not.toHaveTextContent(UNLINK_NOT_DONE);
    expect(within(row('Microsoft')).getByRole('alert')).toBe(alert);
    await expectCalloutUnder(remove, alert.textContent ?? '');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('falls back to the generic removal sentence for a refusal with no known code', async () => {
    unlinkAccountMock.mockResolvedValue({ data: null, error: { status: 500 } });
    render(
      <SignInMethods
        passwordHeld
        passkeyCount={0}
        linked={[DISCORD, MICROSOFT]}
        configured={ALL}
      />,
    );

    await removeAndConfirm(screen.getByRole('button', { name: 'Remove Discord' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(UNLINK_NOT_DONE));
  });

  it('says the sign-in method was not removed when the removal got no answer, and clears it at the next press', async () => {
    unlinkAccountMock.mockRejectedValueOnce(new Error('offline'));
    unlinkAccountMock.mockReturnValueOnce(new Promise(() => {}));
    render(
      <SignInMethods
        passwordHeld
        passkeyCount={0}
        linked={[DISCORD, MICROSOFT]}
        configured={ALL}
      />,
    );
    const remove = screen.getByRole('button', { name: 'Remove Discord' });
    remove.focus();

    await removeAndConfirm(remove);
    expect(await screen.findByRole('alert')).toHaveTextContent(UNLINK_NOT_DONE);
    expect(remove).toHaveFocus();

    await press(remove);

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Show the error/ })).toBeNull();
  });

  it('shows a passed-in callback error as an alert, and none without one', () => {
    const { unmount } = render(
      <SignInMethods passwordHeld passkeyCount={0} linked={[DISCORD]} configured={ALL} />,
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    unmount();

    render(
      <SignInMethods
        passwordHeld
        passkeyCount={0}
        linked={[DISCORD]}
        configured={ALL}
        error={{ message: 'That expired. Start again here.' }}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('That expired. Start again here.');
  });
});

// Better Auth refuses a removal from a session older than its `freshAge`, a day; the Confirm It's You check makes a
// fresh one on the page, and the removal carries on once it is passed.
describe('SignInMethods, removing on a session over a day old', () => {
  // An account holding a passkey and two linked providers, whose session is over a day old.
  const WAYS: SignInWays = { passkeys: 1, password: false, providers: ['discord', 'microsoft'] };
  const check = () => screen.queryByRole('dialog', { name: "Confirm It's You" });

  afterEach(() => {
    unlinkAccountMock.mockReset();
    signInPasskeyMock.mockReset();
  });

  const renderStale = () =>
    renderOnPage(
      <SignInMethods
        passwordHeld={false}
        passkeyCount={1}
        linked={[DISCORD, MICROSOFT]}
        configured={ALL}
        fresh={false}
        ways={WAYS}
      />,
    );

  it('offers Remove on each linked method, and no way to sign out', () => {
    renderStale();

    expect(screen.getByRole('button', { name: 'Remove Discord' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Microsoft' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign In Again' })).toBeNull();
  });

  it("opens the Confirm It's You check once the removal is confirmed, removing nothing yet", async () => {
    renderStale();

    await removeAndConfirm(screen.getByRole('button', { name: 'Remove Microsoft' }));

    expect(await screen.findByRole('dialog', { name: "Confirm It's You" })).toBeVisible();
    expect(within(check()!).getByRole('button', { name: 'Use a Passkey' })).toBeVisible();
    expect(unlinkAccountMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(
      within(row('Microsoft')).getByRole('button', { name: 'Remove Microsoft' }),
    ).toBeVisible();
  });

  it('removes the method once the check is passed, with no second press of Remove', async () => {
    signInPasskeyMock.mockResolvedValue({ data: { session: {} }, error: null });
    unlinkAccountMock.mockResolvedValue({ data: { status: true }, error: null });
    renderStale();
    await removeAndConfirm(screen.getByRole('button', { name: 'Remove Microsoft' }));

    await press(await screen.findByRole('button', { name: 'Use a Passkey' }));

    expect(signInPasskeyMock).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(unlinkAccountMock).toHaveBeenCalledWith({ accountId: 'a-microsoft' }),
    );
    expect(unlinkAccountMock).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(within(row('Microsoft')).getByRole('button', { name: 'Add Microsoft' })).toBeVisible(),
    );
    expect(check()).toBeNull();
  });

  it('removes nothing when the check is closed unpassed', async () => {
    renderStale();
    await removeAndConfirm(screen.getByRole('button', { name: 'Remove Microsoft' }));
    const dialog = await screen.findByRole('dialog', { name: "Confirm It's You" });

    await act(async () => {
      fireEvent(dialog, new Event('cancel', { cancelable: true }));
    });

    await waitFor(() => expect(check()).toBeNull());
    expect(unlinkAccountMock).not.toHaveBeenCalled();
    expect(
      within(row('Microsoft')).getByRole('button', { name: 'Remove Microsoft' }),
    ).toBeVisible();
  });

  it('opens the check when the server refuses the removal because the session aged while the page was open', async () => {
    // The page was drawn on a session under a day old; by the press it is over.
    unlinkAccountMock
      .mockResolvedValueOnce({ data: null, error: { status: 403, code: 'SESSION_NOT_FRESH' } })
      .mockResolvedValueOnce({ data: { status: true }, error: null });
    signInPasskeyMock.mockResolvedValue({ data: { session: {} }, error: null });
    renderOnPage(
      <SignInMethods
        passwordHeld={false}
        passkeyCount={1}
        linked={[DISCORD, MICROSOFT]}
        configured={ALL}
        fresh
        ways={WAYS}
      />,
    );

    await removeAndConfirm(screen.getByRole('button', { name: 'Remove Microsoft' }));

    expect(await screen.findByRole('dialog', { name: "Confirm It's You" })).toBeVisible();
    expect(unlinkAccountMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();

    await press(within(check()!).getByRole('button', { name: 'Use a Passkey' }));

    await waitFor(() => expect(unlinkAccountMock).toHaveBeenCalledTimes(2));
    expect(unlinkAccountMock).toHaveBeenLastCalledWith({ accountId: 'a-microsoft' });
    await waitFor(() =>
      expect(within(row('Microsoft')).getByRole('button', { name: 'Add Microsoft' })).toBeVisible(),
    );
  });
});

describe('SignInMethods, removing on a session under a day old', () => {
  afterEach(() => {
    unlinkAccountMock.mockReset();
    signInPasskeyMock.mockReset();
  });

  it('removes at the confirmed question, with no check', async () => {
    unlinkAccountMock.mockResolvedValue({ data: { status: true }, error: null });
    renderOnPage(
      <SignInMethods
        passwordHeld={false}
        passkeyCount={1}
        linked={[DISCORD, MICROSOFT]}
        configured={ALL}
        fresh
        ways={{ passkeys: 1, password: false, providers: ['discord', 'microsoft'] }}
      />,
    );

    await removeAndConfirm(screen.getByRole('button', { name: 'Remove Microsoft' }));

    expect(unlinkAccountMock).toHaveBeenCalledWith({ accountId: 'a-microsoft' });
    await waitFor(() =>
      expect(within(row('Microsoft')).getByRole('button', { name: 'Add Microsoft' })).toBeVisible(),
    );
    expect(screen.queryByRole('dialog', { name: "Confirm It's You" })).toBeNull();
    expect(signInPasskeyMock).not.toHaveBeenCalled();
  });
});
