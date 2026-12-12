import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LeaveWorkspaceButton from '@/components/LeaveWorkspaceButton';
import { router } from '../../support/next-navigation';
import { expectBefore } from '../../support/interact';
import {
  STEWARD_NOT_MADE,
  stewardMadeButNotLeft,
} from '@/components/LeaveWorkspaceButton/owner-exit';

// The requests are mocked; what the service decides is its own tests'.

const { graphqlRequest } = vi.hoisted(() => ({ graphqlRequest: vi.fn() }));
vi.mock('@/lib/graphql-client', () => ({ graphqlRequest }));

const ID = '00000000-0000-0000-0000-000000000001';
const OTHER = '00000000-0000-0000-0000-000000000002';
const THIRD = '00000000-0000-0000-0000-000000000003';
const SUCCESSORS = [
  { userId: OTHER, name: 'Fixture B', role: 'member' as const },
  { userId: THIRD, name: 'Fixture C', role: 'viewer' as const },
];

const handOver = (dialog: HTMLElement) => within(dialog).getByRole('radio', { name: /^Hand It/ });
const deleteIt = (dialog: HTMLElement) =>
  within(dialog).getByRole('radio', { name: /^Delete Coven/ });

function choose(dialog: HTMLElement, name: string) {
  const box = within(dialog).getByRole('combobox', { name: 'New Steward' });
  fireEvent.focus(box);
  fireEvent.change(box, { target: { value: name } });
  fireEvent.click(within(dialog).getByRole('option', { name: new RegExp(name) }));
}

async function openDialog(successors = SUCCESSORS) {
  render(<LeaveWorkspaceButton workspaceId={ID} name="Fixture Coven" successors={successors} />);
  fireEvent.click(screen.getByRole('button', { name: /^Leave Coven/ }));
  return screen.findByRole('dialog');
}

describe('LeaveWorkspaceButton for the only owner', () => {
  beforeEach(() => {
    router.replace.mockReset();
    router.refresh.mockReset();
    graphqlRequest.mockReset();
  });

  it('stays enabled, and opens a dialog offering both a hand-over and a deletion', async () => {
    render(<LeaveWorkspaceButton workspaceId={ID} name="Fixture Coven" successors={SUCCESSORS} />);
    const leave = screen.getByRole('button', { name: /^Leave Coven/ });
    expect(leave).toBeEnabled();

    fireEvent.click(leave);
    const dialog = await screen.findByRole('dialog');

    expect(handOver(dialog)).toBeChecked();
    expect(deleteIt(dialog)).toBeEnabled();
    expect(within(dialog).getByRole('combobox', { name: 'New Steward' })).toBeEnabled();
    expect(graphqlRequest).not.toHaveBeenCalled();
  });

  it('keeps Promote and Leave enabled with New Steward empty; pressing it flags that field and focuses it, sending nothing', async () => {
    const dialog = await openDialog();
    const box = within(dialog).getByRole('combobox', { name: 'New Steward' });
    expect(handOver(dialog)).toBeChecked();
    expect(box).toHaveValue('');
    expect(box).not.toBeInvalid();
    const promote = within(dialog).getByRole('button', { name: 'Promote and Leave' });
    expect(promote).toBeEnabled();

    fireEvent.click(promote);

    await waitFor(() => expect(box).toHaveFocus());
    expect(box).toBeInvalid();
    expect(graphqlRequest).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('searches the other members by name, each with their role, and offers the chosen one for the hand-over', async () => {
    const dialog = await openDialog();
    const promote = within(dialog).getByRole('button', { name: 'Promote and Leave' });

    const box = within(dialog).getByRole('combobox', { name: 'New Steward' });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: 'fixture c' } });

    expect(within(dialog).getAllByRole('option')).toHaveLength(1);
    expect(within(dialog).getByRole('option', { name: /Fixture C.*Observer/ })).toBeInTheDocument();
    fireEvent.change(box, { target: { value: 'viewer' } });
    expect(within(dialog).queryAllByRole('option')).toHaveLength(0);

    fireEvent.change(box, { target: { value: 'fixture c' } });
    fireEvent.click(within(dialog).getByRole('option', { name: /Fixture C/ }));
    expect(promote).toBeEnabled();
    expect(box).toHaveAccessibleDescription(/Observer/);
  });

  it('promotes the chosen member first, then leaves, then lands on the coven landing', async () => {
    graphqlRequest.mockResolvedValue({});
    const dialog = await openDialog();
    choose(dialog, 'Fixture C');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Promote and Leave' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/coven'));
    // The switcher lists covens from a layout the replace does not re-run.
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(graphqlRequest).toHaveBeenCalledTimes(2);
    expect(graphqlRequest.mock.calls[0][1]).toEqual({
      workspaceId: ID,
      userId: THIRD,
      role: 'owner',
    });
    expect(graphqlRequest.mock.calls[1][1]).toEqual({ workspaceId: ID });
  });

  it('offers the one other member by name, with nothing to search', async () => {
    graphqlRequest.mockResolvedValue({});
    const dialog = await openDialog([SUCCESSORS[0]]);

    expect(within(dialog).queryByRole('combobox')).toBeNull();
    expect(within(dialog).getByRole('radio', { name: /Fixture B/ })).toBeChecked();
    const promote = within(dialog).getByRole('button', { name: 'Promote and Leave' });
    expect(promote).toBeEnabled();

    fireEvent.click(promote);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/coven'));
    // The switcher lists covens from a layout the replace does not re-run.
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(graphqlRequest.mock.calls[0][1]).toEqual({
      workspaceId: ID,
      userId: OTHER,
      role: 'owner',
    });
  });

  it('stays, and says the successor is a Steward but the person did not leave, when the leave after the promotion got no answer', async () => {
    graphqlRequest
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const dialog = await openDialog();
    choose(dialog, 'Fixture B');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Promote and Leave' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      stewardMadeButNotLeft('Fixture B'),
    );
    expect(graphqlRequest).toHaveBeenCalledTimes(2);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('does not leave, and says the member was not made a Steward, when the promotion got no answer', async () => {
    graphqlRequest.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const dialog = await openDialog();
    choose(dialog, 'Fixture B');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Promote and Leave' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(STEWARD_NOT_MADE);
    expectBefore(alert, handOver(dialog));
    expect(graphqlRequest).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('swaps the confirm for Delete once chosen, routing it into its own confirmation and deleting nothing from the dialog', async () => {
    graphqlRequest.mockResolvedValue({ deleteWorkspace: true });
    const dialog = await openDialog();
    expect(within(dialog).queryByRole('button', { name: 'Delete Coven' })).toBeNull();

    fireEvent.click(deleteIt(dialog));
    expect(within(dialog).queryByRole('button', { name: 'Promote and Leave' })).toBeNull();
    expect(within(dialog).queryByRole('combobox')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete Coven' }));

    const confirmation = await screen.findByRole('group', { name: /Delete Fixture Coven/ });
    expect(graphqlRequest).not.toHaveBeenCalled();

    fireEvent.click(within(confirmation).getByRole('button', { name: 'Delete Coven' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/coven'));
    // The switcher lists covens from a layout the replace does not re-run.
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(graphqlRequest.mock.calls[0][1]).toEqual({ workspaceId: ID });
  });

  // A refusal asked over the dialog is said beside Delete, never as a callout over it.
  it('says a refused deletion beside Delete, inside the dialog, which stays open', async () => {
    graphqlRequest.mockRejectedValue(new Error('Forbidden'));
    const dialog = await openDialog();
    fireEvent.click(deleteIt(dialog));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete Coven' }));
    const confirmation = await screen.findByRole('group', { name: /Delete Fixture Coven/ });

    fireEvent.click(within(confirmation).getByRole('button', { name: 'Delete Coven' }));

    const alert = await within(dialog).findByRole('alert');
    const button = within(dialog).getByRole('button', { name: 'Delete Coven' });
    expect(button.parentElement).toContainElement(alert);
    expectBefore(button, alert);
    expectBefore(deleteIt(dialog), alert);
    expect(screen.queryByRole('button', { name: /^Show the error/ })).toBeNull();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('offers the deletion alone when there is no one to hand it to', async () => {
    const dialog = await openDialog([]);

    expect(within(dialog).queryByRole('radio')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Promote and Leave' })).toBeNull();
    expect(within(dialog).queryByRole('combobox')).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Delete Coven' })).toBeEnabled();
  });
});
