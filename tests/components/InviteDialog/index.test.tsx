import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import InviteDialog from '@/components/InviteDialog';
import type { CreateInvitationMutation, CreateInvitationMutationVariables } from '@/gql/graphql';
import {
  mockGraphQLError,
  mockGraphQLMutation,
  mockGraphQLNoAnswer,
} from '../../support/msw/graphql';
import { INVITATION_NOT_SENT } from '@/components/InviteDialog';
import { router } from '../../support/next-navigation';
import { StatusRegionProvider } from '@/components/ClickFeedback/status-region';
import { expectSaidInRegionFrom, statusRegionsNow } from '../../support/click-feedback';
import { expectFocusOnError } from '../../support/error-summary';

// claude-docs/components/invite-dialog.md

const WORKSPACE = '00000000-0000-0000-0000-000000000001';

beforeEach(() => {
  router.refresh.mockClear();
});

const trigger = () => screen.getByRole('button', { name: 'Invite' });
const dialog = () => screen.getByRole('dialog');
const emailField = () => within(dialog()).getByRole('textbox', { name: 'Email Address' });
const send = () => within(dialog()).getByRole('button', { name: 'Send Invitation' });

function open() {
  render(<InviteDialog workspaceId={WORKSPACE} />);
  fireEvent.click(trigger());
}

function unload(): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

function typeAddress(address: string) {
  fireEvent.change(emailField(), { target: { value: address } });
}

function mockSending() {
  const calls: CreateInvitationMutationVariables[] = [];
  mockGraphQLMutation<CreateInvitationMutation, CreateInvitationMutationVariables>(
    'CreateInvitation',
    (variables) => {
      calls.push(variables);
      return { createInvitation: { id: 'i1' } };
    },
  );
  return calls;
}

/** Nothing in the page to copy or follow: no link, no URL or token in the text or in any field's value. The mail carries the only link there is. */
function expectNothingToCopy() {
  expect(screen.queryAllByRole('link')).toEqual([]);
  expect(document.body.innerHTML).not.toMatch(/https?:|\/invite\/|token/i);
  for (const field of document.querySelectorAll('input, textarea')) {
    expect((field as HTMLInputElement).value).not.toMatch(/https?:|\/invite\/|token/i);
  }
}

describe('InviteDialog', () => {
  it('is shut until Invite is pressed, and opens a dialog over the page', async () => {
    render(<InviteDialog workspaceId={WORKSPACE} />);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(trigger());

    expect(dialog()).toBeInTheDocument();
    await waitFor(() => expect(emailField()).toHaveFocus());
  });

  it('keeps Send off until an address is typed', () => {
    open();
    expect(send()).toBeDisabled();

    typeAddress('ada@example.test');

    expect(send()).toBeEnabled();
  });

  it('refuses an address the format rule rejects before anything is sent', async () => {
    const calls = mockSending();
    open();

    typeAddress('ada@example.invalid');
    fireEvent.click(send());

    await waitFor(() => expect(emailField()).toHaveAttribute('aria-invalid', 'true'));
    expect(emailField()).toHaveAccessibleDescription(/\S/);
    expect(calls).toEqual([]);
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('clears the refusal as the address is changed', async () => {
    mockSending();
    open();
    typeAddress('ada.example.test');
    fireEvent.click(send());
    await waitFor(() => expect(emailField()).toHaveAttribute('aria-invalid', 'true'));

    typeAddress('ada@example.test');

    expect(emailField()).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('offers a viewer and a member, never an owner, starting on the viewer', () => {
    open();

    const roles = within(dialog()).getByRole('group', { name: 'Role' });
    const radios = within(roles).getAllByRole('radio');
    expect(radios.map((radio) => (radio as HTMLInputElement).value)).toEqual(['viewer', 'member']);
    expect(within(roles).getByRole('radio', { name: /Observer/ })).toBeChecked();
    expect(within(dialog()).queryByRole('radio', { name: /Steward/ })).toBeNull();
    expect(within(dialog()).queryByRole('option', { name: /Steward/ })).toBeNull();
  });

  it('sends the address, trimmed, with the chosen role for this coven, then says so and refreshes the page behind it', async () => {
    const calls = mockSending();
    open();

    typeAddress('  ada@example.test ');
    fireEvent.click(within(dialog()).getByRole('radio', { name: /Practitioner/ }));
    fireEvent.click(send());

    const sent = await screen.findByText(/Invitation sent to/);
    expect(calls).toEqual([{ workspaceId: WORKSPACE, email: 'ada@example.test', role: 'member' }]);
    expect(sent).toHaveTextContent('ada@example.test');
    expect(router.refresh).toHaveBeenCalledTimes(1);
    // The form is replaced by the confirmation, so nothing can be sent twice.
    expect(within(dialog()).queryByRole('textbox', { name: 'Email Address' })).toBeNull();
    expect(within(dialog()).queryByRole('button', { name: 'Send Invitation' })).toBeNull();
  });

  it('shows no link, URL or token at any point: open, sending, sent or refused', async () => {
    mockSending();
    open();
    expectNothingToCopy();

    typeAddress('ada@example.test');
    expectNothingToCopy();
    fireEvent.click(send());
    expectNothingToCopy();

    await screen.findByText(/Invitation sent to/);
    expectNothingToCopy();
  });

  it('shows no link after a refusal either', async () => {
    mockGraphQLError('CreateInvitation', { code: 'FORBIDDEN', message: 'Forbidden' });
    open();

    typeAddress('ada@example.test');
    fireEvent.click(send());

    await screen.findByRole('alert');
    expectNothingToCopy();
  });

  it('closes from Done and gives the focus back to Invite', async () => {
    mockSending();
    open();
    typeAddress('ada@example.test');
    fireEvent.click(send());
    await screen.findByText(/Invitation sent to/);

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Done' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(trigger()).toHaveFocus();
  });

  // Regression: after a send, nothing reached a status region a screen reader already knew.
  it('keeps the dialog open after a send, saying "Invitation sent" in a status region there before it, and gives the focus back to Invite from Done', async () => {
    const calls = mockSending();
    render(
      <StatusRegionProvider>
        <InviteDialog workspaceId={WORKSPACE} />
      </StatusRegionProvider>,
    );
    fireEvent.click(trigger());
    const before = statusRegionsNow();
    typeAddress('ada@example.test');

    fireEvent.click(send());

    await expectSaidInRegionFrom(before, 'Invitation sent');
    expect(calls).toHaveLength(1);
    expect(dialog()).toBeInTheDocument();

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Done' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(trigger()).toHaveFocus();
  });

  // Regression: Send Invitation, holding the focus, was replaced by Done, and the focus fell out of the dialog.
  it('moves the focus to Done once the invitation is sent', async () => {
    mockSending();
    open();
    typeAddress('ada@example.test');
    send().focus();
    // Precondition: the focus was on the button the send removes.
    expect(send()).toHaveFocus();

    fireEvent.click(send());

    const done = await within(dialog()).findByRole('button', { name: 'Done' });
    await waitFor(() => expect(done).toHaveFocus());
  });

  // Regression: the refusal showed while the focus stayed on Send Invitation.
  it('moves the focus to a refused address, or to a summary linking to it', async () => {
    const calls = mockSending();
    open();
    typeAddress('ada@example.invalid');
    send().focus();
    expect(send()).toHaveFocus();

    fireEvent.click(send());

    await waitFor(() => expectFocusOnError(emailField()));
    expect(calls).toEqual([]);
  });

  // A navigation from inside a modal goes unheld (tests/components/Modal/discard.test.tsx), so the guard here is the tab close and reload.
  it('asks before Cancel, Escape or a tab close discards what was typed, and closes on Discard Changes', async () => {
    open();
    expect(unload()).toBe(false);
    typeAddress('ada@example.test');
    expect(unload()).toBe(true);
    const discard = () => screen.queryByRole('button', { name: 'Discard Changes' });

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(discard()).toBeInTheDocument();
    expect(dialog()).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Keep Editing' }));
    expect(emailField()).toHaveValue('ada@example.test');
    fireEvent(dialog(), new Event('cancel', { cancelable: true }));
    expect(discard()).toBeInTheDocument();
    expect(dialog()).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Discard Changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(trigger()).toHaveFocus();
    expect(unload()).toBe(false);
  });

  it('opens blank again after an invitation was sent', async () => {
    mockSending();
    open();
    typeAddress('ada@example.test');
    fireEvent.click(send());
    await screen.findByText(/Invitation sent to/);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(trigger());

    expect(emailField()).toHaveValue('');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says an address the service refuses beside the field and keeps the form open', async () => {
    mockGraphQLError('CreateInvitation', {
      code: 'VALIDATION',
      fieldErrors: [{ path: ['email'], message: 'That person is in this coven already' }],
    });
    open();

    typeAddress('ada@example.test');
    fireEvent.click(send());

    await waitFor(() => expect(emailField()).toHaveAttribute('aria-invalid', 'true'));
    expect(emailField()).toHaveAccessibleDescription('Error: That person is in this coven already');
    expect(send()).toBeEnabled();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('says any other refusal in an alert and keeps what was typed', async () => {
    mockGraphQLError('CreateInvitation', { code: 'FORBIDDEN', message: 'Forbidden' });
    open();

    typeAddress('ada@example.test');
    fireEvent.click(send());

    await screen.findByRole('alert');
    expect(emailField()).toHaveValue('ada@example.test');
    expect(screen.queryByRole('status')).toBeNull();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('says the invitation was not sent when the send got no answer', async () => {
    mockGraphQLNoAnswer('CreateInvitation');
    open();

    typeAddress('ada@example.test');
    fireEvent.click(send());

    expect(await screen.findByRole('alert')).toHaveTextContent(INVITATION_NOT_SENT);
    expect(router.refresh).not.toHaveBeenCalled();
  });
});
