import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  PublishDocumentDraftMutation,
  PublishDocumentDraftMutationVariables,
} from '@/gql/graphql';
import { router } from '../../support/next-navigation';
import { mockGraphQLError, mockGraphQLMutation } from '../../support/msw/graphql';
import { fill } from '../../support/interact';
import { expectFocusOnError } from '../../support/error-summary';
import { warmImport } from '../../support/warm-import';
import type {
  DiscardVariables,
  SaveDraftWithHeading,
  SaveDraftWithHeadingVariables,
} from './types';

vi.mock('next/navigation', async () => ({
  ...(await import('../../support/next-navigation')),
  usePathname: () => '/keepers/documents/disclaimer',
}));

const { default: DocumentEditor } = await import('@/components/DocumentEditor');

// The editor is a lazy chunk: its first import is slow under coverage and would overrun findByRole's 1 s wait.
warmImport(() => import('@/components/DocumentEditor/editor'));
const { NavigationProvider, usePendingNavigation } = await import('@/lib/navigation');

// The Title and the Lede are fields of the editor's one form: Save Draft, autosave and Publish carry them with the text.

const PUBLISHED = { title: 'Disclaimer', lede: 'What the site does not promise.' };
const DRAFTED = {
  title: 'Fixture Disclaimer Drafted',
  lede: 'What the drafted fixture disclaims.',
};
const BODY = 'Fixturewort grows here.';
const RESTORE = 'Restore Published Version';
/** Longer than the autosave waits after a change, so a save it would make has been sent. */
const PAST_AUTOSAVE_MS = 3100;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  router.push.mockClear();
  router.refresh.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

function Go() {
  const navigation = usePendingNavigation();
  return (
    <button type="button" onClick={() => navigation.navigate('/compendium')}>
      Compendium
    </button>
  );
}

/** Opens on the published heading with no draft, or on a draft's heading at revision 3. */
async function renderOnPage({ draft = false }: { draft?: boolean } = {}): Promise<void> {
  const opening = draft ? DRAFTED : PUBLISHED;
  const published = { publishedTitle: PUBLISHED.title, publishedLede: PUBLISHED.lede };
  render(
    <NavigationProvider>
      <DocumentEditor
        documentId="d1"
        documentKey="disclaimer"
        title={opening.title}
        lede={opening.lede}
        body={BODY}
        publishedBody={BODY}
        revision={draft ? 3 : null}
        nextNumber={2}
        {...published}
      />
      <Go />
    </NavigationProvider>,
  );
  await screen.findByRole('textbox', { name: 'Document Text' });
}

const titleField = () => screen.getByRole('textbox', { name: 'Title' });
const ledeField = () => screen.getByRole('textbox', { name: 'Lede' });
const saveDraft = () => screen.getByRole('button', { name: 'Save Draft' });
const link = () => screen.getByRole('button', { name: 'Compendium' });
const asking = () => screen.queryByRole('dialog', { name: 'Discard Changes?' });

function acceptSaves(): SaveDraftWithHeadingVariables[] {
  const sent: SaveDraftWithHeadingVariables[] = [];
  mockGraphQLMutation<SaveDraftWithHeading, SaveDraftWithHeadingVariables>(
    'SaveDocumentDraft',
    (variables) => {
      sent.push(variables);
      return {
        saveDocumentDraft: {
          id: 'v2',
          number: 2,
          title: variables.title,
          lede: variables.lede,
          body: variables.body,
          revision: (variables.expectedRevision ?? 0) + 1,
        },
      };
    },
  );
  return sent;
}

function unload(): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

async function restoreAndConfirm(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: RESTORE }));
  const question = await screen.findByRole('dialog', { name: RESTORE });
  await act(async () => {
    fireEvent.click(within(question).getByRole('button', { name: RESTORE }));
  });
}

const waitPastAutosave = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(PAST_AUTOSAVE_MS);
  });

describe('the one form', () => {
  it('draws the Title and Lede with the text, and Save Draft as the only save', async () => {
    await renderOnPage({ draft: true });

    expect(titleField()).toHaveValue(DRAFTED.title);
    expect(ledeField()).toHaveValue(DRAFTED.lede);
    expect(screen.getAllByRole('button', { name: /^Save/ })).toEqual([saveDraft()]);
  });

  it('tidies each field with the server’s own transform when it is left', async () => {
    await renderOnPage();

    fill('Title', '  Fixture   Disclaimer  Renamed ');
    fill('Lede', '  What the  fixture disclaims.  ');

    expect(titleField()).toHaveValue('Fixture Disclaimer Renamed');
    expect(ledeField()).toHaveValue('What the  fixture disclaims.');
  });
});

describe('Save Draft', () => {
  it('is enabled by a change to the title or the lede alone, and off again once it is put back', async () => {
    await renderOnPage();
    // Precondition: nothing changed, nothing to save.
    expect(saveDraft()).toBeDisabled();

    fill('Title', DRAFTED.title);
    expect(saveDraft()).toBeEnabled();
    fill('Title', PUBLISHED.title);
    expect(saveDraft()).toBeDisabled();

    fill('Lede', DRAFTED.lede);
    expect(saveDraft()).toBeEnabled();
  });

  it('sends the title, the lede and the text in one call, and has nothing to save after', async () => {
    const sent = acceptSaves();
    await renderOnPage();

    fill('Title', DRAFTED.title);
    fill('Lede', DRAFTED.lede);
    fireEvent.click(saveDraft());

    await waitFor(() =>
      expect(sent).toEqual([
        {
          documentId: 'd1',
          ...DRAFTED,
          body: expect.stringContaining('Fixturewort'),
          expectedRevision: null,
        },
      ]),
    );
    await waitFor(() => expect(saveDraft()).toBeDisabled());
    expect(titleField()).toHaveValue(DRAFTED.title);
  });

  it('is saved by autosave after a change to the lede alone', async () => {
    const sent = acceptSaves();
    await renderOnPage({ draft: true });

    fill('Lede', 'What the autosaved fixture disclaims.');
    // Precondition: nothing goes before the autosave's wait is over.
    expect(sent).toEqual([]);
    await waitPastAutosave();

    expect(sent).toEqual([
      expect.objectContaining({
        documentId: 'd1',
        title: DRAFTED.title,
        lede: 'What the autosaved fixture disclaims.',
        expectedRevision: 3,
      }),
    ]);
  });
});

describe('Publish', () => {
  it('saves an unsaved title with the lede and text first, then publishes', async () => {
    const calls: string[] = [];
    const sent: SaveDraftWithHeadingVariables[] = [];
    mockGraphQLMutation<SaveDraftWithHeading, SaveDraftWithHeadingVariables>(
      'SaveDocumentDraft',
      (variables) => {
        calls.push('save');
        sent.push(variables);
        return {
          saveDocumentDraft: {
            id: 'v3',
            number: 3,
            title: variables.title,
            lede: variables.lede,
            body: variables.body,
            revision: 4,
          },
        };
      },
    );
    mockGraphQLMutation<PublishDocumentDraftMutation, PublishDocumentDraftMutationVariables>(
      'PublishDocumentDraft',
      () => {
        calls.push('publish');
        return { publishDocumentDraft: { number: 3 } };
      },
    );
    await renderOnPage({ draft: true });

    fill('Title', 'Fixture Disclaimer Final');
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    const question = await screen.findByRole('dialog', { name: /^Publish/ });
    fireEvent.click(within(question).getByRole('button', { name: 'Publish' }));

    await waitFor(() => expect(calls).toEqual(['save', 'publish']));
    expect(sent).toEqual([
      expect.objectContaining({
        title: 'Fixture Disclaimer Final',
        lede: DRAFTED.lede,
        expectedRevision: 3,
      }),
    ]);
  });
});

describe('Restore Published Version', () => {
  it('brings back the published title and lede over an open draft’s', async () => {
    const discards: DiscardVariables[] = [];
    mockGraphQLMutation<{ discardDocumentDraft: string }, DiscardVariables>(
      'DiscardDocumentDraft',
      (variables) => {
        discards.push(variables);
        return { discardDocumentDraft: 'v3' };
      },
    );
    await renderOnPage({ draft: true });
    // Precondition: the editor shows the draft's heading, not the published one.
    expect(titleField()).toHaveValue(DRAFTED.title);

    await restoreAndConfirm();

    await waitFor(() => expect(discards).toHaveLength(1));
    await waitFor(() => expect(titleField()).toHaveValue(PUBLISHED.title));
    expect(ledeField()).toHaveValue(PUBLISHED.lede);
    expect(saveDraft()).toBeDisabled();
  });

  it('puts the published title and lede back over unsaved changes with no draft open, sending nothing', async () => {
    const sent = acceptSaves();
    await renderOnPage();
    fill('Title', DRAFTED.title);
    fill('Lede', DRAFTED.lede);

    await restoreAndConfirm();

    await waitFor(() => expect(titleField()).toHaveValue(PUBLISHED.title));
    expect(ledeField()).toHaveValue(PUBLISHED.lede);
    expect(saveDraft()).toBeDisabled();
    await waitPastAutosave();
    expect(sent).toEqual([]);
  });
});

// Never off for an empty required field: the refusal comes from the server on Save (claude-docs/components/field.md).
describe('a blank title or lede', () => {
  it.each([
    ['Title', 'title'],
    ['Lede', 'lede'],
  ] as const)(
    'is sent as it is, and the server’s refusal of an emptied %s lands on that field',
    async (label, field) => {
      const sent: SaveDraftWithHeadingVariables[] = [];
      mockGraphQLError<SaveDraftWithHeadingVariables>(
        'SaveDocumentDraft',
        { code: 'VALIDATION', fieldErrors: [{ path: [field], message: 'Fixture refusal' }] },
        (variables) => sent.push(variables),
      );
      await renderOnPage();

      fill(label, '');
      expect(saveDraft()).toBeEnabled();
      fireEvent.click(saveDraft());

      // No rule in the form stops it: the emptied value reaches the server.
      await waitFor(() => expect(sent).toEqual([expect.objectContaining({ [field]: '' })]));
      const control = screen.getByRole('textbox', { name: label });
      await waitFor(() => expect(control).toHaveAttribute('aria-invalid', 'true'));
      expect(control).toHaveAccessibleDescription(expect.stringContaining('Fixture refusal'));
      expectFocusOnError(control);
      // The change is still unsaved, so Save Draft stays on.
      expect(saveDraft()).toBeEnabled();
    },
  );
});

// The guard's shape is tests/components/Modal/discard.test.tsx's; this is the title and lede's wiring into it.
describe('leaving with an unsaved title or lede', () => {
  it.each(['Title', 'Lede'])(
    'holds a link and a tab close once the %s is changed',
    async (label) => {
      await renderOnPage();
      // Precondition: unchanged, a link goes at once and a tab close is let through.
      expect(unload()).toBe(false);

      fill(label, 'Fixture changed');

      expect(unload()).toBe(true);
      fireEvent.click(link());
      expect(await screen.findByRole('dialog', { name: 'Discard Changes?' })).toBeInTheDocument();
      expect(router.push).not.toHaveBeenCalled();
    },
  );

  it('lets a link and a tab close go once Save Draft has saved the change', async () => {
    const sent = acceptSaves();
    await renderOnPage();
    fill('Lede', DRAFTED.lede);
    // Precondition: the change is held before it is saved.
    expect(unload()).toBe(true);

    fireEvent.click(saveDraft());
    await waitFor(() => expect(sent).toHaveLength(1));
    await waitFor(() => expect(saveDraft()).toBeDisabled());

    expect(unload()).toBe(false);
    fireEvent.click(link());
    expect(asking()).toBeNull();
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/compendium');
  });
});
