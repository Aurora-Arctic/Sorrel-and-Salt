import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { router } from '../../support/next-navigation';
import { mockGraphQLError, mockGraphQLMutation } from '../../support/msw/graphql';
import { fill } from '../../support/interact';
import { expectFocusOnError } from '../../support/error-summary';
import { DocumentInput } from '@/modules/documents/validation/documents';
import { warmImport } from '../../support/warm-import';
import type { UpdateDocumentMutation, UpdateDocumentMutationVariables } from './types';

vi.mock('next/navigation', async () => ({
  ...(await import('../../support/next-navigation')),
  usePathname: () => '/keepers/documents/disclaimer',
}));

const { default: DocumentEditor } = await import('@/components/DocumentEditor');

// The editor is a lazy chunk: its first import is slow under coverage and would overrun findByRole's 1 s wait.
warmImport(() => import('@/components/DocumentEditor/editor'));
const { NavigationProvider, usePendingNavigation } = await import('@/lib/navigation');

// The Title and Lede form above the text: its own Save sends `updateDocument`, which makes no new version.

const TITLE = 'Disclaimer';
const LEDE = 'What the site does not promise.';
const SAVE_NAME = 'Save Title and Lede';

beforeEach(() => {
  router.push.mockClear();
  router.refresh.mockClear();
});

function Go() {
  const navigation = usePendingNavigation();
  return (
    <button type="button" onClick={() => navigation.navigate('/compendium')}>
      Compendium
    </button>
  );
}

async function renderOnPage(): Promise<void> {
  render(
    <NavigationProvider>
      <DocumentEditor
        documentId="d1"
        documentKey="disclaimer"
        title={TITLE}
        lede={LEDE}
        body="Fixturewort grows here."
        publishedBody="Fixturewort grows here."
        revision={null}
        nextNumber={2}
      />
      <Go />
    </NavigationProvider>,
  );
  await screen.findByRole('textbox', { name: 'Document Text' });
}

const titleField = () => screen.getByRole('textbox', { name: 'Title' });
const ledeField = () => screen.getByRole('textbox', { name: 'Lede' });
const saveHeading = () => screen.getByRole('button', { name: SAVE_NAME });
const link = () => screen.getByRole('button', { name: 'Compendium' });
const asking = () => screen.queryByRole('dialog', { name: 'Discard Changes?' });

function acceptUpdates(): UpdateDocumentMutationVariables[] {
  const sent: UpdateDocumentMutationVariables[] = [];
  mockGraphQLMutation<UpdateDocumentMutation, UpdateDocumentMutationVariables>(
    'UpdateDocument',
    (variables) => {
      sent.push(variables);
      return { updateDocument: { id: variables.id, ...variables.input } };
    },
  );
  return sent;
}

function unload(): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

const refusalOf = (input: { title: string; lede: string }, field: 'title' | 'lede') =>
  DocumentInput.safeParse(input).error?.issues.find((issue) => issue.path[0] === field)?.message;

describe('the title and lede', () => {
  it('opens on the document’s title and lede, with nothing to save', async () => {
    await renderOnPage();

    expect(titleField()).toHaveValue(TITLE);
    expect(ledeField()).toHaveValue(LEDE);
    expect(saveHeading()).toBeDisabled();
  });

  it('tidies each field with the server’s own transform when it is left', async () => {
    await renderOnPage();

    fill('Title', '  Fixture   Disclaimer  Renamed ');
    fill('Lede', '  What the  fixture disclaims.  ');

    expect(titleField()).toHaveValue('Fixture Disclaimer Renamed');
    expect(ledeField()).toHaveValue('What the  fixture disclaims.');
  });

  it('sends updateDocument with the edited title and lede, and has nothing to save after', async () => {
    const sent = acceptUpdates();
    await renderOnPage();

    fill('Title', 'Fixture Disclaimer Renamed');
    fill('Lede', 'What the renamed fixture disclaims.');
    fireEvent.click(saveHeading());

    await waitFor(() =>
      expect(sent).toEqual([
        {
          id: 'd1',
          input: {
            title: 'Fixture Disclaimer Renamed',
            lede: 'What the renamed fixture disclaims.',
          },
        },
      ]),
    );
    await waitFor(() => expect(saveHeading()).toBeDisabled());
    expect(titleField()).toHaveValue('Fixture Disclaimer Renamed');
    expect(ledeField()).toHaveValue('What the renamed fixture disclaims.');
  });

  it('sends the unchanged field beside the changed one', async () => {
    const sent = acceptUpdates();
    await renderOnPage();

    fill('Lede', 'What the renamed fixture disclaims.');
    fireEvent.click(saveHeading());

    await waitFor(() =>
      expect(sent).toEqual([
        { id: 'd1', input: { title: TITLE, lede: 'What the renamed fixture disclaims.' } },
      ]),
    );
  });
});

// Never off for an empty required field: the refusal comes on Save instead (claude-docs/components/field.md).
describe('Save Title and Lede', () => {
  it('is disabled only while nothing differs from what was opened', async () => {
    await renderOnPage();
    // Precondition: nothing changed, nothing to save.
    expect(saveHeading()).toBeDisabled();

    fill('Title', 'Fixture Disclaimer Renamed');
    expect(saveHeading()).toBeEnabled();

    fill('Title', TITLE);
    expect(saveHeading()).toBeDisabled();

    fill('Lede', 'What the renamed fixture disclaims.');
    expect(saveHeading()).toBeEnabled();
  });

  it.each(['Title', 'Lede'])('stays enabled with the %s emptied', async (label) => {
    await renderOnPage();

    fill(label, '');

    expect(screen.getByRole('textbox', { name: label })).toHaveValue('');
    expect(saveHeading()).toBeEnabled();
  });
});

describe('a refusal', () => {
  it.each([
    ['Title', 'title'],
    ['Lede', 'lede'],
  ] as const)(
    'puts the refusal of an emptied %s on that field, in the server’s words',
    async (label, field) => {
      const input = { title: TITLE, lede: LEDE, [field]: '' };
      const refusal = refusalOf(input, field);
      // Precondition: the server's own rule refuses the emptied field.
      expect(refusal).toBeTruthy();
      mockGraphQLError('UpdateDocument', {
        code: 'VALIDATION',
        fieldErrors: [{ path: [field], message: refusal! }],
      });
      await renderOnPage();

      fill(label, '');
      fireEvent.click(saveHeading());

      const control = screen.getByRole('textbox', { name: label });
      await waitFor(() => expect(control).toHaveAttribute('aria-invalid', 'true'));
      expect(control).toHaveAccessibleDescription(expect.stringContaining(refusal!));
      expectFocusOnError(control);
    },
  );

  it('puts a server refusal on `lede` beside the Lede field alone', async () => {
    mockGraphQLError('UpdateDocument', {
      code: 'VALIDATION',
      fieldErrors: [{ path: ['lede'], message: 'Fixture refusal of the lede' }],
    });
    await renderOnPage();

    fill('Lede', 'What the renamed fixture disclaims.');
    fireEvent.click(saveHeading());

    await waitFor(() => expect(ledeField()).toHaveAttribute('aria-invalid', 'true'));
    expect(ledeField()).toHaveAccessibleDescription(/\S/);
    expect(titleField()).not.toHaveAttribute('aria-invalid', 'true');
    // The change is still unsaved, so Save stays on.
    expect(saveHeading()).toBeEnabled();
  });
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

  it('lets a link and a tab close go once the change is saved', async () => {
    const sent = acceptUpdates();
    await renderOnPage();
    fill('Lede', 'What the renamed fixture disclaims.');
    // Precondition: the change is held before it is saved.
    expect(unload()).toBe(true);

    fireEvent.click(saveHeading());
    await waitFor(() => expect(sent).toHaveLength(1));
    await waitFor(() => expect(saveHeading()).toBeDisabled());

    expect(unload()).toBe(false);
    fireEvent.click(link());
    expect(asking()).toBeNull();
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/compendium');
  });
});
