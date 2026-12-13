import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { expectCountNearLimit } from '../../support/character-count';
import { TITLE_MAX_LENGTH } from '@/lib/text-limits';
import { HttpResponse } from 'msw/http';
import { describe, expect, it, vi } from 'vitest';
import { renderWithQuery } from '../../support/render-with-query';
import { router } from '../../support/next-navigation';
import CupboardEntryForm from '@/components/CupboardEntryForm';
import type {
  CompendiumValues,
  CupboardEntryFormProps,
  CupboardOverrides,
} from '@/components/CupboardEntryForm/types';
import type { AnnotateCupboardEntryMutation } from '@/gql/graphql';
import { press, typeIn } from '../../support/interact';
import { graphqlLink, mockGraphQLError, mockGraphQLMutation } from '../../support/msw/graphql';
import { server } from '../../support/msw/server';
import { ANNOTATION_NOT_SAVED } from '@/components/CupboardEntryForm';
import type { Variables } from './index.types';

// claude-docs/components/cupboard-entry-form.md

const COMPENDIUM: CompendiumValues = {
  name: 'Testwort',
  description: 'A plant the fixtures grow.',
  safetyNotes: null,
  elements: ['water'],
  celestialBodies: ['Moon'],
  zodiacSigns: [],
  colors: ['green'],
};

const NONE: CupboardOverrides = {
  label: null,
  description: null,
  safetyNotes: null,
  elements: null,
  celestialBodies: null,
  zodiacSigns: null,
  colors: null,
};

function renderForm(overrides: Partial<CupboardOverrides> = {}) {
  const onDone = vi.fn();
  const props: CupboardEntryFormProps = {
    workspaceId: '00000000-0000-4000-8000-000000000001',
    ingredientId: '00000000-0000-4000-8000-000000000002',
    compendium: COMPENDIUM,
    overrides: { ...NONE, ...overrides },
    onDone,
  };
  renderWithQuery(<CupboardEntryForm {...props} />);
  return onDone;
}

function captureSaves(): Variables[] {
  const calls: Variables[] = [];
  mockGraphQLMutation<AnnotateCupboardEntryMutation, Variables>(
    'AnnotateCupboardEntry',
    (variables) => {
      calls.push(variables);
      return { annotateCupboardEntry: { id: 'fixture', revision: 4 } };
    },
  );
  return calls;
}

const saveAnnotation = () => screen.getByRole('button', { name: 'Save Annotation' });
const label = () => screen.getByRole('textbox', { name: 'Label' });

describe('CupboardEntryForm', () => {
  it('gives Label and the four lists a tip, and Description and Safety Notes none', () => {
    renderForm();

    const tips = screen
      .getAllByRole('button', { name: /^About / })
      .map((tip) => tip.getAttribute('aria-label'));
    expect(tips).toEqual([
      'About Label',
      'About Elements',
      'About Celestial Bodies',
      'About Zodiac Signs',
      'About Colours',
    ]);
    expect(screen.getByRole('textbox', { name: 'Description' })).not.toHaveAccessibleDescription();
    expect(screen.getByRole('textbox', { name: 'Safety Notes' })).not.toHaveAccessibleDescription();
  });

  it('keeps Save off until something changes', () => {
    renderForm();

    expect(saveAnnotation()).toBeDisabled();
    typeIn(label(), 'Fixture Wort');
    expect(saveAnnotation()).toBeEnabled();
  });

  it('sends only the fields that changed', async () => {
    const calls = captureSaves();
    const onDone = renderForm();

    typeIn(label(), ' Fixture Wort ');
    press(saveAnnotation());

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls).toHaveLength(1);
    expect(calls[0]?.input).toEqual({ label: 'Fixture Wort' });
    expect(router.refresh).toHaveBeenCalled();
  });

  it('sends null for a field handed back to the Compendium', async () => {
    const calls = captureSaves();
    const onDone = renderForm({ label: 'Fixture Wort', description: 'The coven’s own.' });

    press('Restore Original: Label');
    expect(label()).toHaveValue('');
    expect(
      screen.queryByRole('button', { name: 'Restore Original: Label' }),
    ).not.toBeInTheDocument();
    press(saveAnnotation());

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls[0]?.input).toEqual({ label: null });
  });

  it('sends an emptied list as an empty list, not as null', async () => {
    const calls = captureSaves();
    const onDone = renderForm();

    press('Remove green');
    press(saveAnnotation());

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls[0]?.input).toEqual({ colors: [] });
  });

  it('undoes a removed entry, leaving nothing to save', async () => {
    renderForm();

    press('Remove green');
    expect(saveAnnotation()).toBeEnabled();
    press('Undo');

    await waitFor(() => expect(saveAnnotation()).toBeDisabled());
    expect(screen.getByRole('button', { name: 'Remove green' })).toBeInTheDocument();
  });

  it('makes a list the coven’s own once an entry is added', async () => {
    const calls = captureSaves();
    const onDone = renderForm();

    typeIn(screen.getByLabelText('Colour', { selector: 'input' }), 'indigo');
    press('Add Colour');
    press(saveAnnotation());

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls[0]?.input).toEqual({ colors: ['green', 'indigo'] });
  });

  it('puts a refused label beside the Label field and keeps the form open', async () => {
    mockGraphQLError('AnnotateCupboardEntry', {
      code: 'VALIDATION',
      fieldErrors: [{ path: ['label'], message: 'Another entry in this coven has that label' }],
    });
    const onDone = renderForm();

    typeIn(label(), 'Fixture Wort');
    await act(async () => fireEvent.click(saveAnnotation()));

    await waitFor(() => expect(label()).toBeInvalid());
    expect(label()).toHaveAccessibleDescription(/another entry/i);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('lists a refused Save at the top, takes the focus there, and links to the field', async () => {
    mockGraphQLError('AnnotateCupboardEntry', {
      code: 'VALIDATION',
      fieldErrors: [{ path: ['label'], message: 'Another entry in this coven has that label' }],
    });
    renderForm();

    typeIn(label(), 'Fixture Wort');
    await act(async () => fireEvent.click(saveAnnotation()));

    const summary = await screen.findByRole('group', { name: 'There Is a Problem' });
    expect(summary).toHaveFocus();
    expect(screen.getByRole('link', { name: /another entry/i })).toHaveAttribute(
      'href',
      `#${label().id}`,
    );
  });

  it('says the annotation was not saved when the save got an answer with nothing in it', async () => {
    server.use(
      graphqlLink.mutation('AnnotateCupboardEntry', () => new HttpResponse(null, { status: 502 })),
    );
    renderForm();

    typeIn(label(), 'Fixture Wort');
    await act(async () => fireEvent.click(saveAnnotation()));

    expect(await screen.findByRole('alert')).toHaveTextContent(ANNOTATION_NOT_SAVED);
  });

  it('tidies a label when it is left, and keeps a description’s line breaks', () => {
    captureSaves();
    renderForm();

    typeIn(label(), '  Fixture   Wort ');
    fireEvent.blur(label());
    expect(label()).toHaveValue('Fixture Wort');

    const description = screen.getByRole('textbox', { name: 'Description' });
    typeIn(description, 'One\n\nTwo');
    fireEvent.blur(description);
    expect(description).toHaveValue('One\n\nTwo');
  });

  it('trims the ends of a description and safety notes when they are left', () => {
    captureSaves();
    renderForm();

    const description = screen.getByRole('textbox', { name: 'Description' });
    typeIn(description, 'One  \n\nTwo   \n\n  ');
    fireEvent.blur(description);
    expect(description).toHaveValue('One  \n\nTwo');

    const notes = screen.getByRole('textbox', { name: 'Safety Notes' });
    typeIn(notes, '  Keep dry \n');
    fireEvent.blur(notes);
    expect(notes).toHaveValue('Keep dry');
  });
});

describe('CupboardEntryForm’s character counts', () => {
  it('counts down to the label’s limit as it nears it', () => {
    renderForm();

    expectCountNearLimit(label(), TITLE_MAX_LENGTH);
  });
});
