import { act, fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PasswordSection, {
  GENERIC_CHANGE_ERROR,
  WRONG_CURRENT_PASSWORD,
} from '@/components/PasswordSection';
import { TOO_MANY_ATTEMPTS } from '@/lib/auth-messages';
import type { SetPasswordMutation, SetPasswordMutationVariables } from '@/gql/graphql';
import { PASSWORD_CHECK_UNAVAILABLE } from '@/lib/password-refusals';
import {
  mockGraphQLError,
  mockGraphQLMutation,
  mockGraphQLNoAnswer,
} from '../../support/msw/graphql';
import { NOT_DONE } from '../../support/failure-sentences';
import { router } from '../../support/next-navigation';
import { renderWithQuery } from '../../support/render-with-query';

// Changing goes through Better Auth's client, mocked at its one call; tests/db/password-reset.test.ts proves what the server does with each.
const changePassword = vi.fn();
const requestPasswordReset = vi.fn();
let sessionEmail: string | undefined = 'testwort@example.com';
vi.mock('@/lib/auth-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth-client')>()),
  changePassword: (...args: unknown[]) => changePassword(...args),
  requestPasswordReset: (...args: unknown[]) => requestPasswordReset(...args),
  useSession: () => ({ data: sessionEmail ? { user: { email: sessionEmail } } : null }),
}));

beforeEach(() => {
  sessionEmail = 'testwort@example.com';
  router.refresh.mockReset();
  requestPasswordReset.mockReset();
});

const CURRENT = 'Testwort hums along the hedge';
const CHOSEN = 'Testwort crowns the eastern hedge';

function renderSection(ui: ReactElement) {
  return renderWithQuery(ui);
}

const press = (element: Element) =>
  act(async () => {
    fireEvent.click(element);
  });

const field = (label: string) =>
  screen.getByLabelText(new RegExp(`^${label}`), { selector: 'input' });
const typeInField = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });

describe('PasswordSection, changing a password', () => {
  afterEach(() => {
    changePassword.mockReset();
  });

  const change = () => screen.getByRole('button', { name: 'Change Password' });

  it('keeps Change Password disabled until both fields hold something', async () => {
    renderSection(<PasswordSection hasPassword />);

    expect(change()).toBeDisabled();
    typeInField('Current Password', CURRENT);
    expect(change()).toBeDisabled();
    await act(async () => typeInField('New Password', CHOSEN));
    expect(change()).toBeEnabled();
  });

  it('names the current password to confirm with and the new one to set', () => {
    renderSection(<PasswordSection hasPassword />);

    expect(screen.getByLabelText(/^Current Password/, { selector: 'input' })).toHaveAttribute(
      'autocomplete',
      'current-password',
    );
    expect(screen.getByLabelText(/^New Password/, { selector: 'input' })).toHaveAttribute(
      'autocomplete',
      'new-password',
    );
  });

  it('sends both passwords as typed, signing out every other session, and clears the fields', async () => {
    changePassword.mockResolvedValue({ data: { token: null }, error: null });
    renderSection(<PasswordSection hasPassword />);
    typeInField('Current Password', CURRENT);
    typeInField('New Password', ` ${CHOSEN} `);

    await press(change());

    expect(changePassword).toHaveBeenCalledWith({
      currentPassword: CURRENT,
      newPassword: ` ${CHOSEN} `,
      revokeOtherSessions: true,
    });
    expect(screen.getByRole('status')).toHaveFocus();
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(field('Current Password')).toHaveValue('');
    expect(field('New Password')).toHaveValue('');
  });

  it('shows the busy button while the request is out', async () => {
    changePassword.mockReturnValue(new Promise(() => {}));
    renderSection(<PasswordSection hasPassword />);
    typeInField('Current Password', CURRENT);
    typeInField('New Password', CHOSEN);

    await press(change());

    expect(screen.getByRole('button', { name: /^Changing/ })).toBeDisabled();
  });

  it('puts a wrong current password under its field', async () => {
    changePassword.mockResolvedValue({ error: { status: 400, code: 'INVALID_PASSWORD' } });
    renderSection(<PasswordSection hasPassword />);
    typeInField('Current Password', CURRENT);
    typeInField('New Password', CHOSEN);

    await press(change());

    expect(field('Current Password')).toHaveAccessibleDescription(
      expect.stringContaining(WRONG_CURRENT_PASSWORD),
    );
  });

  it('puts a refusal of the new password under its field', async () => {
    changePassword.mockResolvedValue({ error: { status: 400, code: 'PASSWORD_TOO_SHORT' } });
    renderSection(<PasswordSection hasPassword />);
    typeInField('Current Password', CURRENT);
    typeInField('New Password', 'short');

    await press(change());

    expect(field('New Password')).toHaveAccessibleDescription(
      expect.stringContaining('Use at least 15 characters.'),
    );
  });

  it.each([
    [{ status: 500 }, PASSWORD_CHECK_UNAVAILABLE],
    [{ status: 429 }, TOO_MANY_ATTEMPTS],
    [{ status: 403 }, GENERIC_CHANGE_ERROR],
  ])('answers %o with its sentence', async (error, said) => {
    changePassword.mockResolvedValue({ error });
    renderSection(<PasswordSection hasPassword />);
    typeInField('Current Password', CURRENT);
    typeInField('New Password', CHOSEN);

    await press(change());

    expect(screen.getByRole('alert')).toHaveTextContent(said);
    expect(router.refresh).not.toHaveBeenCalled();
  });
});

describe('PasswordSection, forgotten password', () => {
  const forgot = () => screen.queryByRole('button', { name: 'Forgot Your Password?' });

  it('is offered only to an account with a password and a real address', () => {
    const { unmount } = renderSection(<PasswordSection hasPassword />);
    expect(forgot()).toBeInTheDocument();
    unmount();

    const without = renderSection(<PasswordSection hasPassword={false} />);
    expect(forgot()).toBeNull();
    without.unmount();

    sessionEmail = 'github-42@pending.invalid';
    renderSection(<PasswordSection hasPassword />);
    expect(forgot()).toBeNull();
  });

  it('mails the reset link to the session address and says it was sent', async () => {
    requestPasswordReset.mockResolvedValue({ data: { status: true }, error: null });
    renderSection(<PasswordSection hasPassword />);

    await press(forgot()!);

    expect(requestPasswordReset).toHaveBeenCalledWith({
      email: 'testwort@example.com',
      redirectTo: '/reset-password',
    });
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('leaves an error notice when the link could not be sent', async () => {
    requestPasswordReset.mockResolvedValue({ error: { status: 500 } });
    renderSection(<PasswordSection hasPassword />);

    await press(forgot()!);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('PasswordSection, password managers', () => {
  it('carries the account address as the form username', () => {
    const { container } = renderSection(<PasswordSection hasPassword />);

    const username = container.querySelector<HTMLInputElement>('input[name="username"]');
    expect(username).toHaveValue('testwort@example.com');
    expect(username).toHaveAttribute('autocomplete', 'username');
    expect(field('New Password')).toHaveAttribute('autocomplete', 'new-password');
    expect(field('Current Password')).toHaveAttribute('autocomplete', 'current-password');
  });
});

describe('PasswordSection, setting a first password', () => {
  const set = () => screen.getByRole('button', { name: 'Set Password' });

  it('asks for no current password, and keeps Set Password disabled until one is typed', async () => {
    renderSection(<PasswordSection hasPassword={false} />);

    expect(screen.queryByLabelText(/^Current Password/)).toBeNull();
    expect(set()).toBeDisabled();
    // In `act`: the strength meter loads on the first keystroke and updates when it arrives.
    await act(async () => typeInField('New Password', CHOSEN));
    expect(set()).toBeEnabled();
  });

  it('sets the password through the mutation, then offers the change form', async () => {
    const calls: SetPasswordMutationVariables[] = [];
    mockGraphQLMutation<SetPasswordMutation, SetPasswordMutationVariables>(
      'SetPassword',
      (variables) => {
        calls.push(variables);
        return { setPassword: true };
      },
    );
    renderSection(<PasswordSection hasPassword={false} />);
    typeInField('New Password', CHOSEN);

    await press(set());

    expect(await screen.findByRole('status')).toHaveFocus();
    expect(calls).toEqual([{ newPassword: CHOSEN }]);
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(field('Current Password')).toHaveValue('');
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('puts a refusal of the new password under its field', async () => {
    mockGraphQLError('SetPassword', {
      code: 'VALIDATION',
      fieldErrors: [{ path: ['newPassword'], message: 'Use at least 15 characters.' }],
    });
    renderSection(<PasswordSection hasPassword={false} />);
    typeInField('New Password', 'short');

    await press(set());

    expect(
      await screen.findByText('Use at least 15 characters.', { selector: '*:not(script)' }),
    ).toBeVisible();
    expect(field('New Password')).toHaveAccessibleDescription(
      expect.stringContaining('Use at least 15 characters.'),
    );
    expect(field('New Password')).toHaveFocus();
  });

  it('says any other refusal in the alert region', async () => {
    mockGraphQLError('SetPassword', {
      code: 'FORBIDDEN',
      message: 'Confirm your email address first',
    });
    renderSection(<PasswordSection hasPassword={false} />);
    typeInField('New Password', CHOSEN);

    await press(set());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Confirm your email address first');
    expect(alert).toHaveFocus();
  });

  it('says the password was not set when the request got no answer', async () => {
    mockGraphQLNoAnswer('SetPassword');
    renderSection(<PasswordSection hasPassword={false} />);
    typeInField('New Password', CHOSEN);

    await press(set());

    expect(await screen.findByRole('alert')).toHaveTextContent(NOT_DONE.passwordSet);
  });
});
