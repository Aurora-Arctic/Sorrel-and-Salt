import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, onTestFinished, vi, beforeAll } from 'vitest';
import RecordWorkingButton, { RecordWorkingDialog } from '@/components/RecordWorking';
import type {
  RecordWorkingMembersQuery,
  RecordWorkingMembersQueryVariables,
  RecordWorkingMutation,
  RecordWorkingMutationVariables,
  UpdateWorkingMutation,
  UpdateWorkingMutationVariables,
  WorkingDeductionPreviewQuery,
} from '@/gql/graphql';
import { HttpResponse } from 'msw/http';
import {
  graphqlLink,
  mockGraphQLError,
  mockGraphQLMutation,
  mockGraphQLNoAnswer,
  mockGraphQLQuery,
} from '../../support/msw/graphql';
import { STOCK_PREVIEW_NOT_LOADED } from '@/components/RecordWorking/completion';
import { WORKING_NOT_DELETED, WORKING_NOT_SAVED } from '@/components/RecordWorking/form';
import { dayPickerModule } from '@/components/DateField/lazy-day-picker';
import { server } from '../../support/msw/server';
import { WORKSPACE_ID } from '../../support/constants';
import { router } from '../../support/next-navigation';
import { renderWithQuery } from '../../support/render-with-query';
import { type } from '../../support/interact';
import { answer } from '../../support/discard-guard';

// claude-docs/components/record-working.md

const SPELL = '00000000-0000-4000-8000-000000000002';
const MEMBERS = [
  { id: 'u1', name: 'Testa Owner' },
  { id: 'u2', name: 'Mocka Member' },
];
const RECORDER = { userId: 'u1', name: 'Testa Owner' };
const STEPS = [{ id: 's1', name: 'Testwort' }];

function mockMembers(users: readonly { id: string; name: string | null }[] = MEMBERS) {
  const asked: RecordWorkingMembersQueryVariables[] = [];
  mockGraphQLQuery<RecordWorkingMembersQuery, RecordWorkingMembersQueryVariables>(
    'RecordWorkingMembers',
    (variables) => {
      asked.push(variables);
      const text = (variables.query ?? '').toLowerCase();
      const edges = users
        .filter(({ name }) => name === null || name.toLowerCase().includes(text))
        .map((user) => ({ node: { user } }));
      return { workspace: { id: WORKSPACE_ID, members: { edges } } } as RecordWorkingMembersQuery;
    },
  );
  return asked;
}

beforeEach(() => {
  router.refresh.mockClear();
  mockMembers();
});

const dialog = () => screen.getByRole('dialog');

function mockRecording() {
  const calls: RecordWorkingMutationVariables[] = [];
  mockGraphQLMutation<RecordWorkingMutation, RecordWorkingMutationVariables>(
    'RecordWorking',
    (variables) => {
      calls.push(variables);
      return {
        recordWorking: {
          id: 'w1',
          status: 'draft',
          note: null,
          workedOn: variables.input.workedOn,
          visibility: variables.input.visibility ?? 'private',
          participants: [{ id: 'p1', name: 'Mocka Member', userId: 'u2' }],
        },
      } as RecordWorkingMutation;
    },
  );
  mockGraphQLQuery<WorkingDeductionPreviewQuery>('WorkingDeductionPreview', () => ({
    workingDeductionPreview: {
      deductions: [],
      warnings: [{ position: 1, reason: 'UNSTOCKED', stepId: 's1', stepName: 'Testwort' }],
    },
  }));
  return calls;
}

function openButton(visibility: 'private' | 'workspace' = 'workspace') {
  renderWithQuery(
    <RecordWorkingButton
      workspaceId={WORKSPACE_ID}
      spellId={SPELL}
      spellName="Testwort Tonic"
      spellVisibility={visibility}
      recorder={RECORDER}
      steps={STEPS}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Record a Working of Testwort Tonic' }));
}

// The calendar loads apart from the date field; it has arrived by the time a person opens the dialog.
beforeAll(async () => {
  await dayPickerModule.load();
});

describe('Record a Working', () => {
  it('saves a draft naming a picked member, then closes and refreshes the page', async () => {
    const calls = mockRecording();
    openButton();
    const people = within(dialog()).getByRole('combobox', { name: 'Participants' });
    fireEvent.change(people, { target: { value: 'Mocka' } });
    fireEvent.click(await screen.findByRole('option', { name: 'Mocka Member' }));
    fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Note' }), {
      target: { value: 'Under the new moon' },
    });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      workspaceId: WORKSPACE_ID,
      spellId: SPELL,
      input: {
        note: 'Under the new moon',
        visibility: 'workspace',
        participants: [{ userId: 'u1' }, { userId: 'u2' }],
      },
    });
    expect(calls[0]?.input.workedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.refresh).toHaveBeenCalled();
  });

  it('asks nothing of the server on opening, though the participant box takes the focus', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const asked = mockMembers();
    openButton();
    const people = within(dialog()).getByRole('combobox', { name: 'Participants' });
    await waitFor(() => expect(people).toHaveFocus());
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(asked).toEqual([]);
  });

  it('searches the coven’s members once the typing settles, not on every key', async () => {
    const asked = mockMembers();
    openButton();
    const people = within(dialog()).getByRole('combobox', { name: 'Participants' });
    for (const value of ['M', 'Mo', 'Moc']) fireEvent.change(people, { target: { value } });
    expect(await screen.findByRole('option', { name: 'Mocka Member' })).toBeInTheDocument();
    expect(asked).toEqual([{ workspaceId: WORKSPACE_ID, query: 'Moc', first: 10 }]);
  });

  it('leaves the members already taking part out of the matches', async () => {
    openButton();
    fireEvent.change(within(dialog()).getByRole('combobox', { name: 'Participants' }), {
      target: { value: 'a' },
    });
    expect(await screen.findByRole('option', { name: 'Mocka Member' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Testa Owner' })).toBeNull();
  });

  it('calls a member the server cannot name a former member', async () => {
    mockMembers([{ id: 'u3', name: null }]);
    openButton();
    fireEvent.change(within(dialog()).getByRole('combobox', { name: 'Participants' }), {
      target: { value: 'x' },
    });
    expect(await screen.findByRole('option', { name: 'A former member' })).toBeInTheDocument();
  });

  it('saves, then shows the deduction preview, from Complete', async () => {
    const calls = mockRecording();
    openButton();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Complete' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(await screen.findByRole('list', { name: 'Deductions' })).toHaveTextContent('Testwort');
    expect(within(dialog()).getByRole('button', { name: 'Complete' })).toBeEnabled();
  });

  // One action, one name: the confirm is the same Complete, and is the only one on its step.
  it('names the complete action Complete in both steps, and describes what completing does on the first', async () => {
    mockRecording();
    openButton();
    const first = within(dialog()).getByRole('button', { name: 'Complete' });
    expect(first).toHaveAccessibleDescription(/.+/);

    fireEvent.click(first);
    await within(dialog()).findByRole('list', { name: 'Deductions' });

    expect(within(dialog()).getAllByRole('button', { name: 'Complete' })).toHaveLength(1);
    expect(within(dialog()).getByRole('button', { name: 'Complete' })).toBeEnabled();
    expect(within(dialog()).queryByRole('button', { name: 'Mark Complete' })).toBeNull();
  });

  // The same title the row's own Complete opens its confirm under.
  it('titles the confirm step Complete Working, the action it confirms', async () => {
    mockRecording();
    openButton();
    expect(screen.getByRole('dialog', { name: 'Record a Working' })).toBe(dialog());

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Complete' }));
    await within(dialog()).findByRole('list', { name: 'Deductions' });

    expect(screen.getByRole('dialog', { name: 'Complete Working' })).toBe(dialog());
    expect(screen.queryByRole('dialog', { name: 'Record a Working' })).toBeNull();
  });

  it('draws the loading skeleton while the deduction preview is read', async () => {
    const calls = mockRecording();
    let answer: () => void = () => {};
    server.use(
      graphqlLink.query(
        'WorkingDeductionPreview',
        () =>
          new Promise((resolve) => {
            answer = () =>
              resolve(
                HttpResponse.json({
                  data: { workingDeductionPreview: { deductions: [], warnings: [] } },
                }),
              );
          }),
      ),
    );
    openButton();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Complete' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(await within(dialog()).findByRole('status')).toHaveTextContent('Loading');
    expect(within(dialog()).queryByRole('list', { name: 'Deductions' })).toBeNull();
    answer();
    expect(await within(dialog()).findByRole('list', { name: 'Deductions' })).toBeInTheDocument();
  });

  // A read that never reached the server is asked twice more, a second and then two apart, before it fails.
  it('says the stock preview was not loaded when its read got no answer', async () => {
    const calls = mockRecording();
    mockGraphQLNoAnswer('WorkingDeductionPreview');
    openButton();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Complete' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(await within(dialog()).findByRole('alert', {}, { timeout: 6000 })).toHaveTextContent(
      STOCK_PREVIEW_NOT_LOADED,
    );
    expect(within(dialog()).getByRole('button', { name: 'Back' })).toBeInTheDocument();
  }, 10_000);

  it('says the working was not saved when the save got no answer', async () => {
    mockGraphQLNoAnswer('RecordWorking');
    openButton();

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(WORKING_NOT_SAVED);
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('shuts Participants with the other fields while the save is on its way, so no name is lost', async () => {
    let answer: () => void = () => {};
    server.use(
      graphqlLink.mutation('RecordWorking', ({ variables }) => {
        const workedOn = (variables as RecordWorkingMutationVariables).input.workedOn;
        return new Promise((resolve) => {
          answer = () =>
            resolve(
              HttpResponse.json({
                data: {
                  recordWorking: {
                    id: 'w1',
                    status: 'draft',
                    note: null,
                    workedOn,
                    visibility: 'workspace',
                    participants: [],
                  },
                },
              }),
            );
        });
      }),
    );
    openButton();
    const people = within(dialog()).getByRole('combobox', { name: 'Participants' });
    const removeRecorder = within(dialog()).getByRole('button', { name: /Remove.*Testa Owner/ });
    expect(people).toBeEnabled();
    expect(removeRecorder).toBeEnabled();

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));

    await waitFor(() =>
      expect(within(dialog()).getByRole('textbox', { name: 'Note' })).toBeDisabled(),
    );
    expect(people).toBeDisabled();
    expect(removeRecorder).toBeDisabled();
    answer();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('describes Participants by the service’s refusal of a name', async () => {
    mockGraphQLError('RecordWorking', {
      code: 'VALIDATION',
      fieldErrors: [{ path: ['participants', 0], message: 'Choose a member of this coven' }],
    });
    openButton();
    const people = within(dialog()).getByRole('combobox', { name: 'Participants' });
    expect(people).not.toHaveAccessibleDescription();

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));

    await waitFor(() => expect(people).toHaveAttribute('aria-invalid', 'true'));
    expect(people).toHaveAccessibleDescription('Error: Choose a member of this coven');
  });

  it('describes the Note by the service’s refusal of it', async () => {
    mockGraphQLError('RecordWorking', {
      code: 'VALIDATION',
      fieldErrors: [{ path: ['note'], message: 'Keep the note shorter' }],
    });
    openButton();
    const note = within(dialog()).getByRole('textbox', { name: 'Note' });
    expect(note).not.toHaveAttribute('aria-invalid', 'true');

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));

    await waitFor(() => expect(note).toHaveAttribute('aria-invalid', 'true'));
    expect(note).toHaveAccessibleDescription('Error: Keep the note shorter');
  });

  it('adds a typed name as a chip and sends it as a name', async () => {
    const calls = mockRecording();
    openButton();
    const people = within(dialog()).getByRole('combobox', { name: 'Participants' });
    fireEvent.change(people, { target: { value: 'Guest Witness' } });
    fireEvent.keyDown(people, { key: 'Enter' });
    expect(
      await within(dialog()).findByRole('button', { name: /Remove.*Guest Witness/ }),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.input.participants).toEqual([{ userId: 'u1' }, { name: 'Guest Witness' }]);
  });

  // Text typed and not added is no participant yet: Save and Complete refuse it and say so, rather than drop it.
  describe('with a name typed into Participants and not added', () => {
    const TYPED = 'Guest Witness';
    const people = () => within(dialog()).getByRole('combobox', { name: 'Participants' });

    it.each(['Save Working', 'Complete'])(
      'sends nothing on %s, flags Participants and focuses it',
      async (name) => {
        const calls = mockRecording();
        openButton();
        type('Participants', TYPED);

        fireEvent.click(within(dialog()).getByRole('button', { name }));

        await waitFor(() => expect(people()).toBeInvalid());
        expect(people()).toHaveFocus();
        expect(people()).toHaveAccessibleDescription(
          'Error: Press Enter to add this name, or clear it',
        );
        expect(calls).toEqual([]);
        expect(dialog()).toBeInTheDocument();
      },
    );

    it('sends the name once Enter has added it', async () => {
      const calls = mockRecording();
      openButton();
      type('Participants', TYPED);
      fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));
      await waitFor(() => expect(people()).toBeInvalid());

      fireEvent.keyDown(people(), { key: 'Enter' });
      await within(dialog()).findByRole('button', { name: /Remove.*Guest Witness/ });
      expect(people()).not.toBeInvalid();
      fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));

      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]?.input.participants).toEqual([{ userId: 'u1' }, { name: TYPED }]);
    });

    it('drops the flag once the text is cleared, and then sends', async () => {
      const calls = mockRecording();
      openButton();
      type('Participants', TYPED);
      fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));
      await waitFor(() => expect(people()).toBeInvalid());

      type('Participants', '');
      expect(people()).not.toBeInvalid();
      fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));

      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]?.input.participants).toEqual([{ userId: 'u1' }]);
    });
  });

  it('starts with the recorder as a participant, and sends them', async () => {
    const calls = mockRecording();
    openButton();
    expect(
      within(dialog()).getByRole('button', { name: /Remove.*Testa Owner/ }),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.input.participants).toEqual([{ userId: 'u1' }]);
  });

  it('keeps the recorder out when they are removed, rather than putting them back', async () => {
    const calls = mockRecording();
    openButton();
    fireEvent.click(within(dialog()).getByRole('button', { name: /Remove.*Testa Owner/ }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.input.participants).toEqual([]);
  });

  it('holds the share switch off and shut on a private spell', () => {
    openButton('private');
    const share = within(dialog()).getByRole('switch', { name: 'Share With the Coven' });
    expect(share).not.toBeChecked();
    expect(share).toBeDisabled();
  });

  it('shares with the coven by default on a shared spell, and goes private when switched off', async () => {
    const calls = mockRecording();
    openButton();
    const share = within(dialog()).getByRole('switch', { name: 'Share With the Coven' });
    expect(share).toBeChecked();
    expect(share).toBeEnabled();
    fireEvent.click(share);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.input.visibility).toBe('private');
  });

  it('asks before closing with changes, and closes quietly without any', () => {
    openButton();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Record a Working of Testwort Tonic' }));
    fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Note' }), {
      target: { value: 'x' },
    });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Discard Changes' })).toBeInTheDocument();
  });
});

describe('Edit Working', () => {
  const working = {
    id: 'w9',
    workedOn: '2026-10-01',
    note: 'First try',
    visibility: 'private' as const,
    status: 'draft' as const,
    participants: [{ userId: 'u1', name: 'Testa Owner' }],
  };

  // Typed text in Participants is something to save, so Save is held only while nothing is typed or changed.
  it('enables Save Working once text is typed into Participants on an unchanged working', () => {
    renderWithQuery(
      <RecordWorkingDialog
        workspaceId={WORKSPACE_ID}
        spellId={SPELL}
        spellVisibility="workspace"
        steps={STEPS}
        working={working}
        onClose={vi.fn()}
      />,
    );
    const saveButton = within(dialog()).getByRole('button', { name: 'Save Working' });
    expect(saveButton).toBeDisabled();

    fireEvent.change(within(dialog()).getByRole('combobox', { name: 'Participants' }), {
      target: { value: 'Mocka' },
    });

    expect(saveButton).toBeEnabled();
  });

  it('sends nothing on Save Working while a typed name is not added, and flags Participants', async () => {
    const calls: UpdateWorkingMutationVariables[] = [];
    mockGraphQLMutation<UpdateWorkingMutation, UpdateWorkingMutationVariables>(
      'UpdateWorking',
      (variables) => {
        calls.push(variables);
        return {} as UpdateWorkingMutation;
      },
    );
    renderWithQuery(
      <RecordWorkingDialog
        workspaceId={WORKSPACE_ID}
        spellId={SPELL}
        spellVisibility="workspace"
        steps={STEPS}
        working={working}
        onClose={vi.fn()}
      />,
    );
    const people = within(dialog()).getByRole('combobox', { name: 'Participants' });
    fireEvent.change(people, { target: { value: 'Guest Witness' } });

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));

    await waitFor(() => expect(people).toBeInvalid());
    expect(people).toHaveFocus();
    expect(calls).toEqual([]);
  });

  it('changes the working it was given, rather than recording another', async () => {
    const calls: UpdateWorkingMutationVariables[] = [];
    mockGraphQLMutation<UpdateWorkingMutation, UpdateWorkingMutationVariables>(
      'UpdateWorking',
      (variables) => {
        calls.push(variables);
        return {
          updateWorking: {
            id: 'w9',
            status: 'draft',
            note: 'Second try',
            workedOn: '2026-10-01',
            visibility: 'private',
            participants: [],
          },
        } as UpdateWorkingMutation;
      },
    );
    const onClose = vi.fn();
    renderWithQuery(
      <RecordWorkingDialog
        workspaceId={WORKSPACE_ID}
        spellId={SPELL}
        spellVisibility="workspace"
        steps={STEPS}
        working={working}
        onClose={onClose}
      />,
    );
    expect(screen.getByRole('dialog', { name: 'Edit Working' })).toBeInTheDocument();
    const note = within(dialog()).getByRole('textbox', { name: 'Note' });
    expect(note).toHaveValue('First try');
    expect(
      within(dialog()).getByRole('button', { name: /Remove.*Testa Owner/ }),
    ).toBeInTheDocument();
    fireEvent.change(note, { target: { value: 'Second try' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save Working' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      workspaceId: WORKSPACE_ID,
      id: 'w9',
      input: { note: 'Second try', participants: [{ userId: 'u1' }] },
    });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('says the working was not deleted when the delete got no answer', async () => {
    const onClose = vi.fn();
    renderWithQuery(
      <RecordWorkingDialog
        workspaceId={WORKSPACE_ID}
        spellId={SPELL}
        spellVisibility="workspace"
        steps={STEPS}
        working={working}
        deleteWorking={{
          name: '1 October 2026',
          remove: () => Promise.reject(new TypeError('Failed to fetch')),
        }}
        onClose={onClose}
      />,
    );
    fireEvent.click(within(dialog()).getByRole('button', { name: /^Delete Working/ }));
    const question = (await waitFor(() => answer('Cancel'))).closest('fieldset')!;
    fireEvent.click(within(question).getByRole('button', { name: 'Delete' }));

    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(WORKING_NOT_DELETED);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('draws no Delete Working when recording a new working', () => {
    renderWithQuery(
      <RecordWorkingDialog
        workspaceId={WORKSPACE_ID}
        spellId={SPELL}
        spellVisibility="workspace"
        steps={STEPS}
        deleteWorking={{ name: '1 October 2026', remove: () => Promise.resolve() }}
        onClose={() => {}}
      />,
    );
    expect(screen.getByRole('dialog', { name: 'Record a Working' })).toBeInTheDocument();
    expect(within(dialog()).queryByRole('button', { name: /^Delete Working/ })).toBeNull();
  });

  it.each([
    ['a future day', '2999-01-01', false],
    ['today', new Date().toLocaleDateString('en-CA'), true],
  ])('has Complete %s: enabled is %s', (_name, workedOn, enabled) => {
    renderWithQuery(
      <RecordWorkingDialog
        workspaceId={WORKSPACE_ID}
        spellId={SPELL}
        spellVisibility="workspace"
        steps={STEPS}
        working={{ ...working, workedOn }}
        onClose={() => {}}
      />,
    );
    const complete = within(dialog()).getByRole('button', { name: 'Complete' });
    if (enabled) expect(complete).toBeEnabled();
    else expect(complete).toBeDisabled();
    const reason = within(dialog()).queryByText('Complete on or after 1 January 2999');
    if (enabled) expect(reason).toBeNull();
    else {
      expect(reason).toBeVisible();
      expect(complete).toHaveAccessibleDescription('Complete on or after 1 January 2999');
    }
    expect(within(dialog()).getByRole('button', { name: 'Save Working' })).toBeInTheDocument();
  });

  it('keeps a shared complete working shared', () => {
    renderWithQuery(
      <RecordWorkingDialog
        workspaceId={WORKSPACE_ID}
        spellId={SPELL}
        spellVisibility="workspace"
        steps={STEPS}
        working={{ ...working, status: 'complete', visibility: 'workspace' }}
        onClose={() => {}}
      />,
    );
    const share = within(dialog()).getByRole('switch', { name: 'Share With the Coven' });
    expect(share).toBeChecked();
    expect(share).toBeDisabled();
    expect(within(dialog()).queryByRole('button', { name: 'Complete' })).toBeNull();
  });
});
