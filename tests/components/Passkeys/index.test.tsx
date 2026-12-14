import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatusRegionProvider } from '@/components/ClickFeedback/status-region';
import Passkeys, { ADD_FAILED, LIST_FAILED } from '@/components/Passkeys';
import { LAST_WAY_IN, REMOVE_FAILED, RENAME_FAILED } from '@/components/Passkeys/refusal';
import type { SignInWays } from '@/components/ConfirmIdentity/types';
import type { AccountPasskey } from '@/lib/types';

const addMock = vi.fn();
const listMock = vi.fn();
const updateMock = vi.fn();
const deleteMock = vi.fn();
// The Confirm It's You check's passkey way, for a session too old to add a passkey.
const signInPasskey = vi.fn();
vi.mock('@/lib/auth-client', () => ({
  signIn: {
    passkey: (...args: unknown[]) => signInPasskey(...args),
    email: vi.fn(),
    social: vi.fn(),
  },
  useSession: () => ({ data: { user: { id: 'u-passkeys', email: 'testwort@passkeys.test' } } }),
  passkey: {
    addPasskey: (...args: unknown[]) => addMock(...args),
    listUserPasskeys: (...args: unknown[]) => listMock(...args),
    updatePasskey: (...args: unknown[]) => updateMock(...args),
    deletePasskey: (...args: unknown[]) => deleteMock(...args),
  },
}));

const LAPTOP: AccountPasskey = {
  id: 'pk-laptop',
  name: 'Laptop',
  createdAt: '2026-10-01T09:00:00.000Z',
};
const UNNAMED: AccountPasskey = {
  id: 'pk-unnamed',
  name: null,
  createdAt: '2026-10-02T09:00:00.000Z',
};

const press = (element: Element) =>
  act(async () => {
    fireEvent.click(element);
  });

const renderOnPage = (ui: ReactElement) =>
  render(<StatusRegionProvider>{ui}</StatusRegionProvider>);

const listed = () =>
  within(screen.getByRole('list', { name: 'Passkeys' }))
    .getAllByRole('listitem')
    .map((item) => item.firstElementChild?.textContent);

describe('Passkeys', () => {
  afterEach(() => {
    for (const mock of [addMock, listMock, updateMock, deleteMock, signInPasskey]) mock.mockReset();
  });

  it('lists each passkey by name, an unnamed one as Passkey, with the day it was added', () => {
    render(<Passkeys passkeys={[LAPTOP, UNNAMED]} />);

    expect(listed()).toEqual(['Laptop', 'Passkey']);
    expect(screen.getByText('Added 1 Oct 2026')).toBeInTheDocument();
  });

  it('adds a passkey and lists what the server then holds', async () => {
    addMock.mockResolvedValue({ data: {} });
    listMock.mockResolvedValue({
      data: [LAPTOP, { id: 'pk-new', name: null, createdAt: new Date('2026-10-30T09:00:00Z') }],
    });
    renderOnPage(<Passkeys passkeys={[LAPTOP]} />);

    await press(screen.getByRole('button', { name: 'Add a Passkey' }));

    await waitFor(() => expect(listed()).toEqual(['Laptop', 'Passkey']));
    expect(addMock).toHaveBeenCalledTimes(1);
  });

  it('says so under Add when the prompt is cancelled, and lists nothing new', async () => {
    addMock.mockResolvedValue({ error: { code: 'ERROR_OR_ABORT' } });
    renderOnPage(<Passkeys passkeys={[]} />);
    const add = screen.getByRole('button', { name: 'Add a Passkey' });

    await press(add);

    expect(await screen.findByRole('alert')).toHaveTextContent(ADD_FAILED);
    expect(listMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('list', { name: 'Passkeys' })).not.toBeInTheDocument();
  });

  it('says the list was not loaded when the passkey was added but the re-read got no answer', async () => {
    addMock.mockResolvedValue({ data: {} });
    listMock.mockRejectedValue(new TypeError('Failed to fetch'));
    renderOnPage(<Passkeys passkeys={[]} />);

    await press(screen.getByRole('button', { name: 'Add a Passkey' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(LIST_FAILED);
    expect(listMock).toHaveBeenCalledTimes(1);
  });

  it('keeps autofill off for a passkey’s name', async () => {
    renderOnPage(<Passkeys passkeys={[LAPTOP]} />);

    await press(screen.getByRole('button', { name: 'Rename Laptop' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rename Passkey' });

    expect(within(dialog).getByRole('textbox', { name: /Name/ })).toHaveAttribute(
      'autocomplete',
      'off',
    );
  });

  it('renames a passkey through the dialog, and the list shows the new name', async () => {
    updateMock.mockResolvedValue({ data: { passkey: {} } });
    renderOnPage(<Passkeys passkeys={[LAPTOP]} />);

    await press(screen.getByRole('button', { name: 'Rename Laptop' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rename Passkey' });
    const saveName = within(dialog).getByRole('button', { name: 'Save Name' });
    expect(saveName).toBeDisabled();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Name/ }), {
      target: { value: '  Work Laptop ' },
    });
    await press(saveName);

    await waitFor(() => expect(listed()).toEqual(['Work Laptop']));
    expect(updateMock).toHaveBeenCalledWith({ id: 'pk-laptop', name: 'Work Laptop' });
  });

  it('says the passkey was not renamed when the rename got no answer', async () => {
    updateMock.mockRejectedValue(new TypeError('Failed to fetch'));
    renderOnPage(<Passkeys passkeys={[LAPTOP]} />);

    await press(screen.getByRole('button', { name: 'Rename Laptop' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rename Passkey' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Name/ }), {
      target: { value: 'Work Laptop' },
    });
    await press(within(dialog).getByRole('button', { name: 'Save Name' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(RENAME_FAILED);
    expect(listed()).toEqual(['Laptop']);
  });

  it('asks before removing, and removes nothing until the question is confirmed', async () => {
    deleteMock.mockResolvedValue({ data: { status: true } });
    renderOnPage(<Passkeys passkeys={[LAPTOP, UNNAMED]} />);

    await press(screen.getByRole('button', { name: 'Remove Laptop' }));

    const dialog = await screen.findByRole('dialog', { name: 'Remove Passkey' });
    expect(deleteMock).not.toHaveBeenCalled();
    expect(listed()).toEqual(['Laptop', 'Passkey']);

    await press(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(deleteMock).not.toHaveBeenCalled();
    expect(listed()).toEqual(['Laptop', 'Passkey']);
  });

  it('removes a passkey once confirmed, and the list no longer holds it', async () => {
    deleteMock.mockResolvedValue({ data: { status: true } });
    renderOnPage(<Passkeys passkeys={[LAPTOP, UNNAMED]} />);

    await press(screen.getByRole('button', { name: 'Remove Laptop' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove Passkey' });
    await press(within(dialog).getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(listed()).toEqual(['Passkey']));
    expect(deleteMock).toHaveBeenCalledWith({ id: 'pk-laptop' });
  });

  it('keeps the last way in listed when the server refuses it, saying why under Remove', async () => {
    deleteMock.mockResolvedValue({ error: { code: 'LAST_SIGN_IN_METHOD' } });
    renderOnPage(<Passkeys passkeys={[LAPTOP]} />);
    const remove = screen.getByRole('button', { name: 'Remove Laptop' });
    // A real press focuses the button; fireEvent does not.
    remove.focus();

    await press(remove);
    const dialog = await screen.findByRole('dialog', { name: 'Remove Passkey' });
    await press(within(dialog).getByRole('button', { name: 'Remove' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(LAST_WAY_IN);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(listed()).toEqual(['Laptop']);
  });

  it('says the passkey was not removed when the removal got no answer', async () => {
    deleteMock.mockRejectedValue(new TypeError('Failed to fetch'));
    renderOnPage(<Passkeys passkeys={[LAPTOP]} />);

    await press(screen.getByRole('button', { name: 'Remove Laptop' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove Passkey' });
    await press(within(dialog).getByRole('button', { name: 'Remove' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(REMOVE_FAILED);
    expect(listed()).toEqual(['Laptop']);
  });
});

// Better Auth refuses to add a passkey from a session older than its `freshAge`, a day; the Confirm It's You check
// makes a fresh one on the page, and the add carries on once it is passed.
describe('Passkeys, adding on a session over a day old', () => {
  // An account holding a passkey and a password, whose session is over a day old.
  const WAYS: SignInWays = { passkeys: 1, password: true, providers: [] };
  const NEW_PASSKEY = { id: 'pk-new', name: null, createdAt: new Date('2026-10-30T09:00:00Z') };
  const check = () => screen.queryByRole('dialog', { name: "Confirm It's You" });

  afterEach(() => {
    for (const mock of [addMock, listMock, signInPasskey]) mock.mockReset();
  });

  it("opens the Confirm It's You check instead of the prompt, asking the server nothing yet", async () => {
    renderOnPage(<Passkeys passkeys={[LAPTOP]} fresh={false} ways={WAYS} />);

    await press(screen.getByRole('button', { name: 'Add a Passkey' }));

    expect(await screen.findByRole('dialog', { name: "Confirm It's You" })).toBeVisible();
    expect(within(check()!).getByRole('button', { name: 'Use a Passkey' })).toBeVisible();
    expect(addMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('adds the passkey once the check is passed, with no second press of Add', async () => {
    signInPasskey.mockResolvedValue({ data: { session: {} }, error: null });
    addMock.mockResolvedValue({ data: {} });
    listMock.mockResolvedValue({ data: [LAPTOP, NEW_PASSKEY] });
    renderOnPage(<Passkeys passkeys={[LAPTOP]} fresh={false} ways={WAYS} />);
    await press(screen.getByRole('button', { name: 'Add a Passkey' }));

    await press(await screen.findByRole('button', { name: 'Use a Passkey' }));

    expect(signInPasskey).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(listed()).toEqual(['Laptop', 'Passkey']));
    expect(addMock).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(check()).toBeNull());
  });

  it('adds nothing when the check is closed unpassed', async () => {
    renderOnPage(<Passkeys passkeys={[LAPTOP]} fresh={false} ways={WAYS} />);
    await press(screen.getByRole('button', { name: 'Add a Passkey' }));
    const dialog = await screen.findByRole('dialog', { name: "Confirm It's You" });

    await act(async () => {
      fireEvent(dialog, new Event('cancel', { cancelable: true }));
    });

    await waitFor(() => expect(check()).toBeNull());
    expect(addMock).not.toHaveBeenCalled();
    expect(listed()).toEqual(['Laptop']);
    expect(screen.getByRole('button', { name: 'Add a Passkey' })).toBeInTheDocument();
  });

  it('opens the check when the server refuses the add because the session aged while the page was open', async () => {
    // The page was drawn on a session under a day old; by the press it is over.
    addMock
      .mockResolvedValueOnce({
        data: null,
        error: { status: 403, code: 'SESSION_NOT_FRESH', message: 'Session is not fresh' },
      })
      .mockResolvedValueOnce({ data: {} });
    listMock.mockResolvedValue({ data: [LAPTOP, NEW_PASSKEY] });
    signInPasskey.mockResolvedValue({ data: { session: {} }, error: null });
    renderOnPage(<Passkeys passkeys={[LAPTOP]} fresh ways={WAYS} />);

    await press(screen.getByRole('button', { name: 'Add a Passkey' }));

    expect(await screen.findByRole('dialog', { name: "Confirm It's You" })).toBeVisible();
    expect(addMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();

    await press(within(check()!).getByRole('button', { name: 'Use a Passkey' }));

    await waitFor(() => expect(listed()).toEqual(['Laptop', 'Passkey']));
    expect(addMock).toHaveBeenCalledTimes(2);
  });
});

describe('Passkeys, adding on a session under a day old', () => {
  afterEach(() => {
    for (const mock of [addMock, listMock, signInPasskey]) mock.mockReset();
  });

  it('goes straight to the passkey prompt, with no check', async () => {
    addMock.mockResolvedValue({ data: {} });
    listMock.mockResolvedValue({
      data: [LAPTOP, { id: 'pk-new', name: null, createdAt: new Date('2026-10-30T09:00:00Z') }],
    });
    renderOnPage(
      <Passkeys passkeys={[LAPTOP]} fresh ways={{ passkeys: 1, password: true, providers: [] }} />,
    );

    await press(screen.getByRole('button', { name: 'Add a Passkey' }));

    await waitFor(() => expect(listed()).toEqual(['Laptop', 'Passkey']));
    expect(addMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog', { name: "Confirm It's You" })).toBeNull();
    expect(signInPasskey).not.toHaveBeenCalled();
  });
});
