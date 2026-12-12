import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import IngredientForm from '@/components/IngredientForm';
import { COMPENDIUM_EDIT_NOTICE } from '@/components/IngredientForm/compendium-notice';
import type { IngredientFormProps, IngredientFormValues } from '@/components/IngredientForm/types';
import { EMPTY_VALUES } from '@/components/IngredientForm/values';
import type {
  DeleteWorkspaceIngredientMutation,
  DeleteWorkspaceIngredientMutationVariables,
} from '@/gql/graphql';
import {
  mockGraphQLError,
  mockGraphQLMutation,
  mockGraphQLNoAnswer,
} from '../../support/msw/graphql';
import { INGREDIENT_NOT_DELETED } from '@/components/IngredientForm';
import { duplicateHref, textbox, waitFor } from '../../support/ingredient-form';
import { renderWithQuery } from '../../support/render-with-query';
import { openSections } from '../../support/ingredient-sections';
import { choose, press, type } from '../../support/interact';
import {
  ENTRY_ID,
  WORKSPACE_ID,
  acceptCovenUpdate,
  offerNothing,
} from '../../support/msw/ingredient-lookups';

const FOLK_ID = '5a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c03';

const TESTWORT: IngredientFormValues = {
  ...EMPTY_VALUES,
  name: 'Testwort',
  nomenclature: 'botanical',
  canonicalName: 'Fixtura testalis',
  folkNames: [{ value: 'Hedge Fixture', id: FOLK_ID }],
};

function renderEdit(props: Pick<IngredientFormProps, 'onDeleted'> = {}) {
  const onSaved = vi.fn();
  offerNothing();
  renderWithQuery(
    <IngredientForm
      duplicateHref={duplicateHref}
      workspaceId={WORKSPACE_ID}
      entry={{ id: ENTRY_ID, values: TESTWORT }}
      onSaved={onSaved}
      {...props}
    />,
  );
  return { onSaved };
}

function acceptCovenDelete() {
  const calls: DeleteWorkspaceIngredientMutationVariables[] = [];
  mockGraphQLMutation<
    DeleteWorkspaceIngredientMutation,
    DeleteWorkspaceIngredientMutationVariables
  >('DeleteWorkspaceIngredient', (variables) => {
    calls.push(variables);
    return { deleteIngredient: String(variables.id) };
  });
  return calls;
}

const button = (name: string) => screen.getByRole('button', { name });
const noButton = (name: string) =>
  expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();

describe("IngredientForm editing a coven's own entry", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('carries no notice that it edits the compendium', () => {
    renderEdit();
    expect(textbox('Name')).toHaveValue('Testwort');
    expect(screen.queryByText(COMPENDIUM_EDIT_NOTICE)).not.toBeInTheDocument();
  });

  it('saves the whole entry over itself in the coven, and opens it', async () => {
    const calls = acceptCovenUpdate();
    const { onSaved } = renderEdit();

    expect(textbox('Name')).toHaveValue('Testwort');
    noButton('Save & Add Another');
    expect(button('Save Ingredient')).toBeDisabled();

    type('Name', 'Mockwort');
    press('Save Ingredient');

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      workspaceId: WORKSPACE_ID,
      id: ENTRY_ID,
      input: {
        name: 'Mockwort',
        nomenclature: 'botanical',
        canonicalName: 'Fixtura testalis',
        folkNames: ['Hedge Fixture'],
        variants: [],
      },
    });
    expect(onSaved).toHaveBeenCalledWith(
      { id: ENTRY_ID, name: 'Mockwort', slug: 'mockwort-fixtura-testalis', revision: 1 },
      'open',
    );
  });

  // Regression: choosing None on an entry that had a formal name blocked Save.
  it('saves an entry reclassified as None, sending the kind and no formal name', async () => {
    const calls = acceptCovenUpdate();
    const { onSaved } = renderEdit();
    openSections('Identity');
    expect(textbox('Formal Name')).toHaveValue('Fixtura testalis');

    choose('Classification', 'None');
    expect(textbox('Formal Name')).toHaveValue('');
    press('Save Ingredient');

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.input).toMatchObject({ nomenclature: 'none' });
    expect(calls[0]?.input.canonicalName || null).toBeNull();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it('draws Delete Ingredient as the bin icon with no visible text, and it still opens the question', () => {
    renderEdit();

    const bin = screen.getByRole('button', { name: 'Delete Ingredient' });
    expect(bin.querySelector('svg')).not.toBeNull();
    expect(bin.className).toContain('icon-tip__remove');
    expect(bin.className).not.toContain('btn');
    expect(bin.querySelector('.visually-hidden')).not.toBeNull();
    press('Delete Ingredient');
    expect(button('Cancel')).toBeInTheDocument();
  });

  it('deletes the entry from the coven once confirmed, naming it, and says why when refused', async () => {
    const onDeleted = vi.fn();
    renderEdit({ onDeleted });

    press('Delete Ingredient');
    expect(screen.getByRole('group', { name: /Testwort/ })).toBeInTheDocument();
    expect(button('Cancel')).toHaveFocus();
    press('Cancel');
    noButton('Delete');

    mockGraphQLError('DeleteWorkspaceIngredient', {
      code: 'NOT_FOUND',
      message: 'No such ingredient',
    });
    press('Delete Ingredient');
    await act(async () => {
      press('Delete');
    });
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(onDeleted).not.toHaveBeenCalled();

    const calls = acceptCovenDelete();
    press('Delete Ingredient');
    press('Delete');

    await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
    expect(calls).toEqual([{ id: ENTRY_ID, workspaceId: WORKSPACE_ID }]);
  });

  it('says the ingredient was not deleted when the delete got no answer', async () => {
    mockGraphQLNoAnswer('DeleteWorkspaceIngredient');
    const onDeleted = vi.fn();
    renderEdit({ onDeleted });

    press('Delete Ingredient');
    await act(async () => {
      press('Delete');
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(INGREDIENT_NOT_DELETED);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('places a refusal beside the field it names, and keeps what was typed', async () => {
    mockGraphQLError('UpdateWorkspaceIngredient', {
      code: 'VALIDATION',
      fieldErrors: [{ path: ['name'], message: 'Testwort is taken in this coven' }],
    });
    const { onSaved } = renderEdit();

    type('Name', 'Mockwort');
    press('Save Ingredient');

    await waitFor(() => expect(textbox('Name')).toBeInvalid());
    expect(textbox('Name')).toHaveAccessibleDescription(/Testwort is taken in this coven/);
    expect(textbox('Name')).toHaveValue('Mockwort');
    expect(onSaved).not.toHaveBeenCalled();
  });
});
