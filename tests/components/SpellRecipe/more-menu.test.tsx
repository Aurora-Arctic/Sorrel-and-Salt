import { screen, waitFor, within } from '@testing-library/react';
import type { Route } from 'next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SpellMoreMenu from '@/components/SpellRecipe/more-menu';
import type {
  SpellVisibility,
  DeleteSpellMutation,
  DeleteSpellMutationVariables,
  DuplicateSpellMutation,
  DuplicateSpellMutationVariables,
} from '@/gql/graphql';
import { press } from '../../support/interact';
import {
  mockGraphQLError,
  mockGraphQLMutation,
  mockGraphQLNoAnswer,
} from '../../support/msw/graphql';
import { SPELL_NOT_DUPLICATED } from '@/components/SpellRecipe/duplicate-spell';
import { SPELL_NOT_DELETED } from '@/components/SpellRecipe/delete-spell';
import { WORKSPACE_ID } from '../../support/constants';
import { router } from '../../support/next-navigation';
import { renderWithQuery } from '../../support/render-with-query';

// claude-docs/components/spell-recipe.md

const ID = '00000000-0000-4000-8000-000000000002';
const COPY_ID = '00000000-0000-4000-8000-000000000003';
const DELETED_HREF = '/coven/fixture-coven/grimoire?deleted=Fixture+Working' as Route;

function renderMenu({
  canDuplicate = true,
  canDelete = true,
  canPrint = true,
  visibility,
}: {
  canDuplicate?: boolean;
  canDelete?: boolean;
  canPrint?: boolean;
  visibility?: SpellVisibility;
} = {}) {
  return renderWithQuery(
    <main>
      <h1>Fixture Working</h1>
      <SpellMoreMenu
        workspaceId={WORKSPACE_ID}
        covenSlug="fixture-coven"
        spellId={ID}
        name="Fixture Working"
        deletedHref={DELETED_HREF}
        canDuplicate={canDuplicate}
        canDelete={canDelete}
        canPrint={canPrint}
        visibility={visibility}
      />
    </main>,
  );
}

const dots = () => screen.getByRole('button', { name: 'More for Fixture Working' });
const choose = (name: string) => {
  press(dots());
  press(screen.getByRole('menuitem', { name }));
};

describe('SpellMoreMenu', () => {
  beforeEach(() => {
    router.push.mockClear();
    router.replace.mockClear();
  });

  it('offers Duplicate, Print and Delete to a role that may do both', async () => {
    renderMenu();
    press(dots());
    expect((await screen.findAllByRole('menuitem')).map((item) => item.textContent)).toEqual([
      'Duplicate',
      'Print',
      'Delete',
    ]);
  });

  it('offers only Duplicate to a role that may not delete', async () => {
    renderMenu({ canDelete: false });
    press(dots());
    expect((await screen.findAllByRole('menuitem')).map((item) => item.textContent)).toEqual([
      'Duplicate',
      'Print',
    ]);
  });

  it('offers only Print and Delete to a role that may not duplicate', async () => {
    renderMenu({ canDuplicate: false });
    press(dots());
    expect((await screen.findAllByRole('menuitem')).map((item) => item.textContent)).toEqual([
      'Print',
      'Delete',
    ]);
  });

  it('draws no menu when it holds nothing, as on a card, which does not print', () => {
    renderMenu({ canDuplicate: false, canDelete: false, canPrint: false });
    expect(screen.queryByRole('button', { name: /^More for/ })).not.toBeInTheDocument();
  });

  it('opens the print dialog when Print is chosen', () => {
    // jsdom has no `window.print`.
    const print = vi.fn();
    vi.stubGlobal('print', print);
    renderMenu();
    expect(print).not.toHaveBeenCalled();
    choose('Print');
    expect(print).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('draws Print as its own button, not a menu, for a role that may do nothing else', () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    renderMenu({ canDuplicate: false, canDelete: false });
    expect(screen.queryByRole('button', { name: /^More for/ })).not.toBeInTheDocument();
    press(screen.getByRole('button', { name: 'Print Fixture Working' }));
    expect(print).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('shows the dots as busy from the choice of Duplicate until the copy opens, so a second cannot run', async () => {
    mockGraphQLMutation<DuplicateSpellMutation, DuplicateSpellMutationVariables>(
      'DuplicateSpell',
      () => ({ duplicateSpell: { id: COPY_ID } }),
    );
    renderMenu();
    expect(dots()).not.toHaveAttribute('aria-busy');

    choose('Duplicate');

    const busy = await screen.findByRole('button', { name: 'Duplicating' });
    expect(busy).toHaveAttribute('aria-busy', 'true');
    expect(busy).toHaveAttribute('aria-disabled', 'true');
  });

  it("duplicates the spell and leaves for the Drafts tab with the copy's dialog open", async () => {
    const calls: DuplicateSpellMutationVariables[] = [];
    mockGraphQLMutation<DuplicateSpellMutation, DuplicateSpellMutationVariables>(
      'DuplicateSpell',
      (variables) => {
        calls.push(variables);
        return { duplicateSpell: { id: COPY_ID } };
      },
    );
    renderMenu();

    choose('Duplicate');

    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(
        `/coven/fixture-coven/grimoire/drafts?edit=${COPY_ID}`,
      ),
    );
    expect(calls).toEqual([{ workspaceId: WORKSPACE_ID, id: ID }]);
  });

  it('says why when the service refuses a duplicate, and goes nowhere', async () => {
    mockGraphQLError('DuplicateSpell', {
      code: 'FORBIDDEN',
      message: 'Not allowed to create a spell here.',
    });
    renderMenu();

    choose('Duplicate');

    expect(await screen.findByRole('alert')).toHaveTextContent(/not allowed/i);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('says the spell was not duplicated when the duplicate got no answer', async () => {
    mockGraphQLNoAnswer('DuplicateSpell');
    renderMenu();

    choose('Duplicate');

    expect(await screen.findByRole('alert')).toHaveTextContent(SPELL_NOT_DUPLICATED);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('asks before deleting, deletes nothing on Cancel, and gives the dots the focus back', async () => {
    const calls: DeleteSpellMutationVariables[] = [];
    mockGraphQLMutation<DeleteSpellMutation, DeleteSpellMutationVariables>(
      'DeleteSpell',
      (variables) => {
        calls.push(variables);
        return { deleteSpell: String(variables.id) };
      },
    );
    renderMenu();

    choose('Delete');
    const ask = screen.getByRole('alertdialog', { name: 'Delete Spell' });
    expect(within(ask).getByText('Fixture Working')).toBeInTheDocument();
    press(within(ask).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(dots()).toHaveFocus();
    expect(calls).toEqual([]);
  });

  it('tells the author of a private spell only what is true of it: no one else loses it', () => {
    renderMenu({ visibility: 'private' });
    choose('Delete');
    const ask = screen.getByRole('alertdialog', { name: 'Delete Spell' });
    expect(ask).not.toHaveTextContent(/member/);
    expect(ask).toHaveTextContent(
      'Delete Fixture Working? It is gone for good, and nothing in stock changes.',
    );
  });

  it('tells the deleter of a shared spell that the coven loses it', () => {
    renderMenu({ visibility: 'workspace' });
    choose('Delete');
    expect(screen.getByRole('alertdialog', { name: 'Delete Spell' })).toHaveTextContent(
      'Delete Fixture Working? It leaves the grimoire for every member of the coven, and nothing in stock changes.',
    );
  });

  it("deletes the spell, replaces the address with the list's, and gives the list's heading the focus", async () => {
    const calls: DeleteSpellMutationVariables[] = [];
    mockGraphQLMutation<DeleteSpellMutation, DeleteSpellMutationVariables>(
      'DeleteSpell',
      (variables) => {
        calls.push(variables);
        return { deleteSpell: String(variables.id) };
      },
    );
    const view = renderMenu();

    choose('Delete');
    press(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(DELETED_HREF));
    expect(calls).toEqual([{ id: ID, workspaceId: WORKSPACE_ID }]);
    expect(router.push).not.toHaveBeenCalled();
    // Busy until the list arrives, so the focus is not handed back to the page first.
    expect(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: /Delet/ }),
    ).toBeDisabled();

    view.rerender(
      <main>
        <h1>Grimoire</h1>
      </main>,
    );
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: 'Grimoire' })).toHaveFocus(),
    );
  });

  it('shows the service’s refusal of a delete and gives the dots the focus back', async () => {
    mockGraphQLError('DeleteSpell', { code: 'NOT_FOUND', message: 'No such spell in this coven' });
    renderMenu();

    choose('Delete');
    press(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(dots()).toHaveFocus();
  });

  it('says the spell was not deleted when the delete got no answer', async () => {
    mockGraphQLNoAnswer('DeleteSpell');
    renderMenu();

    choose('Delete');
    press(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(SPELL_NOT_DELETED);
    expect(router.replace).not.toHaveBeenCalled();
  });
});
