import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { router } from '../../support/next-navigation';
import type {
  PublishDocumentDraftMutation,
  PublishDocumentDraftMutationVariables,
  SaveDocumentDraftMutation,
  SaveDocumentDraftMutationVariables,
} from '@/gql/graphql';
import { HttpResponse } from 'msw/http';
import { graphqlLink, mockGraphQLMutation, mockGraphQLNoAnswer } from '../../support/msw/graphql';
import { DRAFT_NOT_PUBLISHED } from '@/components/DocumentEditor/editor';
import { server } from '../../support/msw/server';
import { warmImport } from '../../support/warm-import';

vi.mock('next/navigation', async () => ({
  ...(await import('../../support/next-navigation')),
  usePathname: () => '/keepers/documents/disclaimer',
}));

const { default: DocumentEditor } = await import('@/components/DocumentEditor');

// The editor is a lazy chunk: its first import is slow under coverage and would overrun findByRole's 1 s wait.
warmImport(() => import('@/components/DocumentEditor/editor'));
const { NavigationProvider, usePendingNavigation } = await import('@/lib/navigation');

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

async function renderOnPage({ revision = null }: { revision?: number | null } = {}) {
  render(
    <NavigationProvider>
      <DocumentEditor
        documentId="d1"
        documentKey="disclaimer"
        title="Disclaimer"
        lede="What the site does not promise."
        publishedTitle="Disclaimer"
        publishedLede="What the site does not promise."
        body="Fixturewort grows here."
        publishedBody="Fixturewort grows here."
        revision={revision}
        nextNumber={2}
      />
      <Go />
    </NavigationProvider>,
  );
  return screen.findByRole('textbox', { name: 'Document Text' });
}

async function change(text: HTMLElement): Promise<void> {
  const node = document.createTreeWalker(text, NodeFilter.SHOW_TEXT).nextNode() as Text;
  const range = document.createRange();
  range.setStart(node, 0);
  range.setEnd(node, 'Fixturewort'.length);
  // The editor reads a selection on `selectionchange`, throttled, so the wait lets it land.
  await act(async () => {
    text.focus();
    fireEvent.focus(text);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    await vi.advanceTimersByTimeAsync(150);
  });
  fireEvent.click(
    within(screen.getByRole('toolbar', { name: 'Document Text Formatting' })).getByRole('button', {
      name: 'Bold',
    }),
  );
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save Draft' })).toBeEnabled());
}

function unload(): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

const link = () => screen.getByRole('button', { name: 'Compendium' });
const asking = () => screen.queryByRole('dialog', { name: 'Discard Changes?' });

describe('publishing', () => {
  it('reads the page again once the publish lands', async () => {
    const sent: PublishDocumentDraftMutationVariables[] = [];
    mockGraphQLMutation<PublishDocumentDraftMutation, PublishDocumentDraftMutationVariables>(
      'PublishDocumentDraft',
      (variables) => {
        sent.push(variables);
        return { publishDocumentDraft: { number: 2 } };
      },
    );
    await renderOnPage({ revision: 3 });

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    const question = await screen.findByRole('dialog', { name: 'Publish Disclaimer' });
    fireEvent.click(within(question).getByRole('button', { name: 'Publish' }));

    // Precondition: the publish was sent, with the open draft's revision.
    await waitFor(() => expect(sent).toEqual([{ documentId: 'd1', expectedRevision: 3 }]));
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
  });

  it('says the draft was not published when the publish got no answer', async () => {
    mockGraphQLNoAnswer('PublishDocumentDraft');
    await renderOnPage({ revision: 3 });

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    const question = await screen.findByRole('dialog', { name: 'Publish Disclaimer' });
    fireEvent.click(within(question).getByRole('button', { name: 'Publish' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(DRAFT_NOT_PUBLISHED);
  });
});

// The guard's shape is tests/components/Modal/discard.test.tsx's; this is the editor's wiring.
describe('leaving with unsaved changes', () => {
  it('holds a link and a tab close once the text is changed', async () => {
    const text = await renderOnPage();
    // Precondition: unchanged, a link goes at once and a tab close is let through.
    expect(unload()).toBe(false);

    await change(text);

    expect(unload()).toBe(true);
    fireEvent.click(link());
    // The question takes the focus from the editor, which updates after the click, so the question is awaited.
    expect(await screen.findByRole('dialog', { name: 'Discard Changes?' })).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('lets a link and a tab close go once the change is saved', async () => {
    const saved: string[] = [];
    mockGraphQLMutation<SaveDocumentDraftMutation, SaveDocumentDraftMutationVariables>(
      'SaveDocumentDraft',
      (variables) => {
        saved.push(variables.body);
        return { saveDocumentDraft: { id: 'd1', revision: 1 } };
      },
    );
    const text = await renderOnPage();
    await change(text);
    // Precondition: the change is held before it is saved.
    expect(unload()).toBe(true);

    const saveDraft = screen.getByRole('button', { name: 'Save Draft' });
    fireEvent.click(saveDraft);
    await waitFor(() => expect(saved).toHaveLength(1));
    // Found by name: while the save is in flight the button is named Saving Draft, so this waits for the save to land.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save Draft' })).toBeDisabled());

    expect(unload()).toBe(false);
    fireEvent.click(link());
    expect(asking()).toBeNull();
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/compendium');
  });

  it('lets a tab close go while a publish of the changed text is in flight', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const saved: string[] = [];
    server.use(
      graphqlLink.mutation<SaveDocumentDraftMutation, SaveDocumentDraftMutationVariables>(
        'SaveDocumentDraft',
        async ({ variables }) => {
          saved.push(variables.body);
          await gate;
          return HttpResponse.json({ data: { saveDocumentDraft: { id: 'd1', revision: 1 } } });
        },
      ),
    );
    mockGraphQLMutation<PublishDocumentDraftMutation, PublishDocumentDraftMutationVariables>(
      'PublishDocumentDraft',
      () => ({ publishDocumentDraft: { number: 2 } }),
    );
    const text = await renderOnPage();
    await change(text);
    // Precondition: the change is held before the publish starts.
    expect(unload()).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    const question = await screen.findByRole('dialog', { name: 'Publish Disclaimer' });
    fireEvent.click(within(question).getByRole('button', { name: 'Publish' }));
    // Precondition: the publish is in flight, its save sent and not yet answered.
    await waitFor(() => expect(saved).toHaveLength(1));

    // Released even when the check fails, so the request ends before the test does.
    try {
      expect(unload()).toBe(false);
    } finally {
      release();
    }
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
  });
});
