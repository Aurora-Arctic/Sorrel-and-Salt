import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StatusRegionProvider } from '@/components/ClickFeedback/status-region';
import ConfirmIdentity from '@/components/ConfirmIdentity';
import ReturnedAccountNotice from '@/components/ConfirmIdentity/returned-account-notice';
import { CHECKED_ACCOUNT_KEY } from '@/lib/checked-account';

// A provider check keeps the id it left as; the Sign-In tab compares it with the session it returns to.
const signInSocial = vi.fn();
vi.mock('@/lib/auth-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth-client')>()),
  signIn: { social: (...args: unknown[]) => signInSocial(...args) },
  useSession: () => ({ data: { user: { id: LEAVING_ID, email: 'testwort@returned.test' } } }),
}));

const LEAVING_ID = 'user-leaving-testwort';
const OTHER_ID = 'user-other-testwort';

beforeEach(() => {
  vi.stubGlobal('location', { assign: vi.fn() });
  signInSocial.mockResolvedValue({ data: {}, error: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
  signInSocial.mockReset();
  sessionStorage.clear();
  localStorage.clear();
});

const everythingStored = () =>
  JSON.stringify([...Object.entries(sessionStorage), ...Object.entries(localStorage)]);

describe('ConfirmIdentity, keeping the account it left as', () => {
  it('stores the signed-in user id and nothing else, under one key, before the provider is called', async () => {
    let storedWhenCalled: string | null = null;
    signInSocial.mockImplementation(async () => {
      storedWhenCalled = sessionStorage.getItem(CHECKED_ACCOUNT_KEY);
      return { data: {}, error: null };
    });
    render(
      <StatusRegionProvider>
        <ConfirmIdentity
          ways={{ passkeys: 0, password: false, providers: ['google'] }}
          onConfirmed={vi.fn()}
          onClose={vi.fn()}
        />
      </StatusRegionProvider>,
    );

    await act(async () => {
      fireEvent.click(
        within(await screen.findByRole('dialog', { name: "Confirm It's You" })).getByRole(
          'button',
          { name: 'Continue with Google' },
        ),
      );
    });

    expect(signInSocial).toHaveBeenCalledTimes(1);
    expect(storedWhenCalled).toBe(LEAVING_ID);
    expect(sessionStorage).toHaveLength(1);
    expect(sessionStorage.getItem(CHECKED_ACCOUNT_KEY)).toBe(LEAVING_ID);
    expect(localStorage).toHaveLength(0);
  });

  it('never stores a typed password', async () => {
    render(
      <StatusRegionProvider>
        <ConfirmIdentity
          ways={{ passkeys: 0, password: true, providers: ['google'] }}
          onConfirmed={vi.fn()}
          onClose={vi.fn()}
        />
      </StatusRegionProvider>,
    );
    const dialog = await screen.findByRole('dialog', { name: "Confirm It's You" });
    await act(async () => {
      fireEvent.change(within(dialog).getByLabelText(/^Password/, { selector: 'input' }), {
        target: { value: 'Testwort hums along the hedge' },
      });
    });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Continue with Google' }));
    });

    expect(signInSocial).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(CHECKED_ACCOUNT_KEY)).toBe(LEAVING_ID);
    expect(everythingStored()).not.toContain('hedge');
  });
});

describe('ReturnedAccountNotice, on the Sign-In tab after a provider check', () => {
  it('says the page now shows another account when the ids differ, and clears the key', async () => {
    sessionStorage.setItem(CHECKED_ACCOUNT_KEY, LEAVING_ID);
    render(<ReturnedAccountNotice userId={OTHER_ID} />);

    expect(await screen.findByRole('alert')).toBeVisible();
    expect(sessionStorage.getItem(CHECKED_ACCOUNT_KEY)).toBeNull();
  });

  it('keeps the notice on a later render, with the key still cleared', async () => {
    sessionStorage.setItem(CHECKED_ACCOUNT_KEY, LEAVING_ID);
    const { rerender } = render(<ReturnedAccountNotice userId={OTHER_ID} />);
    expect(await screen.findByRole('alert')).toBeVisible();

    rerender(<ReturnedAccountNotice userId={OTHER_ID} />);

    expect(screen.getByRole('alert')).toBeVisible();
    expect(sessionStorage.getItem(CHECKED_ACCOUNT_KEY)).toBeNull();
  });

  it('shows nothing when the same account came back, and clears the key', async () => {
    sessionStorage.setItem(CHECKED_ACCOUNT_KEY, LEAVING_ID);
    render(<ReturnedAccountNotice userId={LEAVING_ID} />);

    await vi.waitFor(() => expect(sessionStorage.getItem(CHECKED_ACCOUNT_KEY)).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows nothing when no check left the page', () => {
    render(<ReturnedAccountNotice userId={OTHER_ID} />);

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(sessionStorage).toHaveLength(0);
  });
});
