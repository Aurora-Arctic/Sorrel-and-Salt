import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { FormProvider, useForm } from 'react-hook-form';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import IngredientForm from '@/components/IngredientForm';
import { COMPENDIUM_EDIT_NOTICE } from '@/components/IngredientForm/compendium-notice';
import {
  FormField,
  LookupListField,
  useDeitySuggestions,
} from '@/components/IngredientForm/suggestions';
import type {
  IngredientFormInput,
  IngredientFormProps,
  IngredientFormValues,
} from '@/components/IngredientForm/types';
import {
  EMPTY_VALUES,
  EMPTY_VARIANT,
  compendiumResolver,
} from '@/components/IngredientForm/values';
import type {
  DeleteCompendiumIngredientMutation,
  DeleteCompendiumIngredientMutationVariables,
  SetCompendiumEntryReviewedMutation,
  SetCompendiumEntryReviewedMutationVariables,
  SetCompendiumEntryShownMutation,
  SetCompendiumEntryShownMutationVariables,
} from '@/gql/graphql';
import { DEBOUNCE_MS } from '@/lib/debounce';
import {
  mockGraphQLError,
  mockGraphQLMutation,
  mockGraphQLNoAnswer,
} from '../../support/msw/graphql';
import { REVIEW_MARK_AFTER_SAVE } from '@/components/IngredientForm';
import {
  answer,
  expectAnswered,
  expectAskingOver,
  renderInModal,
} from '../../support/discard-guard';
import { box, textbox, waitFor, duplicateHref } from '../../support/ingredient-form';
import { renderWithQuery } from '../../support/render-with-query';
import { openSections } from '../../support/ingredient-sections';
import { choose, press, type } from '../../support/interact';
import {
  ENTRY_ID,
  acceptCompendiumCreate,
  acceptUpdate,
  offerCompendium,
  offerDuplicates,
  offerEntryUsers,
  offerForms,
  offerNames,
  offerNothing,
  offerReferences,
} from '../../support/msw/ingredient-lookups';

// claude-docs/components/ingredient-form.md, "Stories and tests"

const OTHER_ID = '9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d';
const CATEGORY_ID = 'c4a8e2f1-7b3d-4c9e-a6f5-1d2e3f4a5b6c';

const TESTWORT: IngredientFormValues = {
  ...EMPTY_VALUES,
  name: 'Testwort',
  nomenclature: 'botanical',
  canonicalName: 'Fixtura testalis',
  celestialBodies: [{ value: 'Mockury' }],
  categoryIds: [CATEGORY_ID],
};

function renderForm(props: Partial<Extract<IngredientFormProps, { workspaceId: null }>> = {}) {
  const onSaved = vi.fn();
  const onDeleted = vi.fn();
  const asks = offerNothing();
  renderWithQuery(
    <IngredientForm
      duplicateHref={duplicateHref}
      workspaceId={null}
      onSaved={onSaved}
      onDeleted={onDeleted}
      {...props}
    />,
  );
  return { onSaved, onDeleted, asks };
}

function renderPickOnly() {
  const onSubmit = vi.fn();
  const Harness = () => {
    const methods = useForm<IngredientFormValues, unknown, IngredientFormInput>({
      defaultValues: {
        ...EMPTY_VALUES,
        name: 'Testwort',
        nomenclature: 'none',
        variants: [EMPTY_VARIANT],
      },
      resolver: compendiumResolver,
    });
    return (
      <FormProvider {...methods}>
        <form onSubmit={methods.handleSubmit(onSubmit)}>
          <FormField workspaceId={null} at="variants.0" pickOnly />
          <LookupListField
            workspaceId={null}
            useSuggestions={useDeitySuggestions}
            name="deities"
            ordered
            pickOnly
            legend="Deities"
            entry="Deity"
          />
          <button type="submit">Save Ingredient</button>
        </form>
      </FormProvider>
    );
  };
  offerNothing();
  renderWithQuery(<Harness />);
  return onSubmit;
}

const renderEntry = (values: IngredientFormValues = TESTWORT) =>
  renderForm({ entry: { id: ENTRY_ID, values } });

const button = (name: string) => screen.getByRole('button', { name });
const noButton = (name: string) =>
  expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
async function search(name: string, text: string) {
  act(() => box(name).focus());
  type(name, text);
  await act(() => vi.advanceTimersByTimeAsync(DEBOUNCE_MS));
}
const suggestions = (name: string) => screen.getByRole('listbox', { name: `${name} suggestions` });

function acceptDelete() {
  const calls: DeleteCompendiumIngredientMutationVariables[] = [];
  mockGraphQLMutation<
    DeleteCompendiumIngredientMutation,
    DeleteCompendiumIngredientMutationVariables
  >('DeleteCompendiumIngredient', (variables) => {
    calls.push(variables);
    return { deleteCompendiumIngredient: String(variables.id) };
  });
  return calls;
}

describe('IngredientForm on the compendium', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('a new entry', () => {
    it('marks the classification required, refusing a save without one, then creates a compendium entry with no categories yet, and opens it', async () => {
      const calls = acceptCompendiumCreate();
      const { onSaved } = renderForm();
      expect(button('Save & Add Another')).toBeInTheDocument();

      expect(box('Classification')).toBeRequired();
      type('Name', 'Testwort');
      press('Save Ingredient');

      await waitFor(() => expect(box('Classification')).toBeInvalid());
      expect(calls).toHaveLength(0);

      choose('Classification', 'None');
      press('Save Ingredient');

      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]).toMatchObject({
        input: { name: 'Testwort', nomenclature: 'none', categoryIds: [] },
      });
      expect(calls[0]).not.toHaveProperty('workspaceId');
      expect(onSaved).toHaveBeenCalledWith(
        { id: ENTRY_ID, name: 'Testwort', slug: 'testwort-fixtura-testalis', revision: 1 },
        'open',
      );
    });

    it('links a near match where the page says', async () => {
      renderForm({ duplicateHref: (match) => `/curator/compendium?edit=${match.slug}` });
      offerDuplicates([
        { id: OTHER_ID, name: 'Testworts', canonicalName: null, slug: 'testworts' },
      ]);

      type('Name', 'Testwort');
      await act(() => vi.advanceTimersByTimeAsync(DEBOUNCE_MS));

      expect(await screen.findByRole('link', { name: /^Testworts/ })).toHaveAttribute(
        'href',
        '/curator/compendium?edit=testworts',
      );
    });

    // Regression: an entry whose substitute links an ingredient in forms, with none chosen, opened as the readback gives it, its Form of X box registering a key the values lacked.
    // React's development double mount then counted the untouched entry changed, and closing asked.
    it('closes an untouched entry at once whose substitute links an ingredient with no form chosen', () => {
      offerNothing();
      const values: IngredientFormValues = {
        ...TESTWORT,
        substitutes: [
          {
            value: 'Mockleaf',
            link: {
              id: OTHER_ID,
              canonicalName: null,
              forms: ['Oil'],
              description: null,
              isGlobal: true,
              variants: [{ id: '5d6e7f8a-9b0c-4d1e-8f2a-3b4c5d6e7f8a', form: 'Oil', group: null }],
            },
          },
        ],
      };
      const onClose = renderInModal(
        (done) => (
          <IngredientForm
            duplicateHref={duplicateHref}
            workspaceId={null}
            entry={{ id: ENTRY_ID, values }}
            onSaved={vi.fn()}
            onDeleted={done}
          />
        ),
        { strict: true },
      );

      expect(screen.getByRole('button', { name: 'Save Ingredient' })).toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));

      expect(screen.queryByRole('button', { name: 'Discard Changes' })).not.toBeInTheDocument();
      expect(onClose).toHaveBeenCalledOnce();
    });
  });

  describe('the lookups', () => {
    it('ask with a null workspaceId, so they read the compendium alone', async () => {
      renderForm();
      const asks = {
        forms: offerForms([]),
        names: offerNames([]),
        references: offerReferences([]),
        duplicates: offerDuplicates([]),
      };

      type('Name', 'Testwort');
      await search('New Form', 'ro');
      // The list is in the document only once the lookup has settled, a tick after the debounce, so it is awaited.
      expect(
        within(await screen.findByRole('listbox', { name: 'New Form suggestions' })).queryByRole(
          'option',
          { name: /Use what you typed/ },
        ),
      ).toBeNull();
      await search('Folk Name', 'mo');
      await search('Reference', 'fi');

      await waitFor(() => {
        for (const calls of Object.values(asks)) expect(calls.length).toBeGreaterThan(0);
      });
      for (const calls of Object.values(asks)) {
        for (const variables of calls) expect(variables.workspaceId).toBeNull();
      }
    });

    // Every row a pick-only box offers is the compendium's, so the rows are listed flat.
    it('offer the Form box the curated forms alone, flat, and never the typed text', async () => {
      renderPickOnly();
      offerForms([
        {
          id: OTHER_ID,
          value: 'Root',
          description: null,
          group: 'Plant part',
          icon: null,
          curated: true,
          claimants: [],
        },
        {
          id: null,
          value: 'Rootlets',
          description: null,
          group: null,
          icon: null,
          curated: false,
          claimants: [],
        },
      ]);

      await search('Form', 'ro');

      const forms = suggestions('Form');
      await waitFor(() => within(forms).getByRole('option', { name: /^Root/ }));
      expect(within(forms).getAllByRole('option')).toHaveLength(1);
      expect(within(forms).queryByRole('group')).not.toBeInTheDocument();
    });

    it('hold a save while a pick-only box holds text', async () => {
      const onSubmit = renderPickOnly();

      type('Deity', 'Mockate');
      fireEvent.click(screen.getByRole('button', { name: 'Save Ingredient' }));

      await waitFor(() => expect(box('Deity')).toBeInvalid());
      expect(box('Deity')).toHaveAccessibleDescription(expect.stringContaining('Mockate'));
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });

  describe('an entry given to it', () => {
    it('says that it edits the compendium, as a new entry does not, and suggests substitutes from the compendium, leaving out the entry itself', async () => {
      renderForm();
      expect(screen.queryByText(COMPENDIUM_EDIT_NOTICE)).not.toBeInTheDocument();
      cleanup();

      renderEntry();
      expect(screen.getByText(COMPENDIUM_EDIT_NOTICE)).toBeInTheDocument();

      const asks = offerCompendium([
        {
          id: ENTRY_ID,
          name: 'Testwort',
          canonicalName: 'Fixtura testalis',
          description: null,
          isGlobal: true,
          variants: [],
        },
        {
          id: OTHER_ID,
          name: 'Mockwort',
          canonicalName: 'Fixtura vulgaris',
          description: null,
          isGlobal: true,
          variants: [
            { id: '5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e', form: 'Root', formChoice: null },
          ],
        },
      ]);
      openSections('Relations');

      await search('Substitute Ingredient', 'wort');

      const list = suggestions('Substitute Ingredient');
      await waitFor(() => within(list).getByRole('option', { name: /Mockwort/ }));
      expect(within(list).queryByRole('option', { name: /Testwort/ })).not.toBeInTheDocument();
      expect(asks[asks.length - 1]).toMatchObject({ query: 'wort' });
    });

    const reviewSwitch = () => screen.getByRole('switch', { name: 'Reviewed' });
    const noSwitch = () => expect(screen.queryByRole('switch', { name: 'Reviewed' })).toBeNull();
    const shownSwitch = () => screen.getByRole('switch', { name: 'Shown in Compendium' });

    // The two flags are crossed between the edits, so a switch reading the other's flag fails.
    it('offers the Reviewed and Shown switches only when the page gives a review, each starting from its own flag, Shown off on an add with no categories', () => {
      renderForm();
      noSwitch();
      cleanup();

      renderEntry();
      noSwitch();
      cleanup();

      renderForm({ review: { reviewed: false } });
      expect(reviewSwitch()).not.toBeChecked();
      expect(shownSwitch()).not.toBeChecked();
      cleanup();

      renderForm({
        entry: { id: ENTRY_ID, values: TESTWORT },
        review: { reviewed: true, shown: false },
      });
      expect(reviewSwitch()).toBeChecked();
      expect(shownSwitch()).not.toBeChecked();
      cleanup();

      renderForm({
        entry: { id: ENTRY_ID, values: TESTWORT },
        review: { reviewed: false, shown: true },
      });
      expect(reviewSwitch()).not.toBeChecked();
      expect(shownSwitch()).toBeChecked();
    });

    describe('the Reviewed switch', () => {
      const REVIEW_ID = ENTRY_ID;

      function acceptReview() {
        const calls: SetCompendiumEntryReviewedMutationVariables[] = [];
        mockGraphQLMutation<
          SetCompendiumEntryReviewedMutation,
          SetCompendiumEntryReviewedMutationVariables
        >('SetCompendiumEntryReviewed', (variables) => {
          calls.push(variables);
          return { setCompendiumEntryReviewed: { id: String(variables.id) } };
        });
        return calls;
      }

      // Regression: with every section closed on an edit, the switch was the first shown field, so
      // the modal opened with the focus on it at the form's foot rather than on the dialog.
      it('leaves the focus off the switch as the modal opens on an edit', async () => {
        offerNothing();
        renderInModal(() => (
          <IngredientForm
            duplicateHref={duplicateHref}
            workspaceId={null}
            entry={{ id: ENTRY_ID, values: TESTWORT }}
            review={{ reviewed: false }}
          />
        ));
        await act(async () => {});

        expect(reviewSwitch()).not.toHaveFocus();
        expect(screen.getByRole('dialog')).toHaveFocus();
      });

      it('makes the form changed when flipped, without saving anything', async () => {
        const review = acceptReview();
        const saves = acceptUpdate();
        renderForm({ entry: { id: ENTRY_ID, values: TESTWORT }, review: { reviewed: false } });
        expect(button('Save Ingredient')).toBeDisabled();

        fireEvent.click(reviewSwitch());

        expect(reviewSwitch()).toBeChecked();
        expect(button('Save Ingredient')).toBeEnabled();
        await act(async () => {});
        expect(review).toHaveLength(0);
        expect(saves).toHaveLength(0);
      });

      it('is sent with Save after the edit, for the entry it edited', async () => {
        const review = acceptReview();
        const saves = acceptUpdate();
        renderForm({ entry: { id: ENTRY_ID, values: TESTWORT }, review: { reviewed: false } });

        fireEvent.click(reviewSwitch());
        press('Save Ingredient');

        await waitFor(() => expect(review).toHaveLength(1));
        expect(saves).toHaveLength(1);
        expect(review[0]).toEqual({ id: REVIEW_ID, reviewed: true });
        await waitFor(() => expect(button('Save Ingredient')).toBeDisabled());
      });

      it('is sent with the create of a new entry, for the id the create answered with', async () => {
        const review = acceptReview();
        const creates = acceptCompendiumCreate();
        renderForm({ review: { reviewed: false } });

        type('Name', 'Testwort');
        choose('Classification', 'None');
        fireEvent.click(reviewSwitch());
        press('Save Ingredient');

        await waitFor(() => expect(review).toHaveLength(1));
        expect(creates).toHaveLength(1);
        expect(review[0]).toEqual({ id: REVIEW_ID, reviewed: true });
      });

      it('says the review mark was not saved after the entry was, when the mark got no answer', async () => {
        mockGraphQLNoAnswer('SetCompendiumEntryReviewed');
        const saves = acceptUpdate();
        renderForm({ entry: { id: ENTRY_ID, values: TESTWORT }, review: { reviewed: false } });

        fireEvent.click(reviewSwitch());
        press('Save Ingredient');

        expect(await screen.findByRole('alert')).toHaveTextContent(REVIEW_MARK_AFTER_SAVE);
        expect(saves).toHaveLength(1);
      });

      it('is not sent when it was left as the page had it', async () => {
        const review = acceptReview();
        const saves = acceptUpdate();
        const { onSaved } = renderForm({
          entry: { id: ENTRY_ID, values: TESTWORT },
          review: { reviewed: true },
        });

        type('Name', 'Mockwort');
        press('Save Ingredient');

        await waitFor(() => expect(onSaved).toHaveBeenCalled());
        expect(saves).toHaveLength(1);
        expect(review).toHaveLength(0);
      });

      it('is saved by Close, which closes without asking', async () => {
        const review = acceptReview();
        acceptUpdate();
        offerNothing();
        const onClose = renderInModal((done) => (
          <IngredientForm
            duplicateHref={duplicateHref}
            workspaceId={null}
            entry={{ id: ENTRY_ID, values: TESTWORT }}
            review={{ reviewed: false }}
            onSaved={vi.fn()}
            onDeleted={done}
          />
        ));

        fireEvent.click(reviewSwitch());
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));

        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(screen.queryByRole('button', { name: 'Discard Changes' })).not.toBeInTheDocument();
        expect(review).toHaveLength(1);
      });
    });

    describe('the Shown in Compendium switch', () => {
      function refuseAnyShownWrite() {
        const calls: SetCompendiumEntryShownMutationVariables[] = [];
        mockGraphQLMutation<
          SetCompendiumEntryShownMutation,
          SetCompendiumEntryShownMutationVariables
        >('SetCompendiumEntryShown', (variables) => {
          calls.push(variables);
          return { setCompendiumEntryShown: { id: String(variables.id) } };
        });
        return calls;
      }

      it('changes the form when flipped and writes nothing until Save', async () => {
        const separate = refuseAnyShownWrite();
        const saves = acceptUpdate();
        renderForm({
          entry: { id: ENTRY_ID, values: TESTWORT },
          review: { reviewed: false, shown: true },
        });
        expect(button('Save Ingredient')).toBeDisabled();

        fireEvent.click(shownSwitch());

        expect(shownSwitch()).not.toBeChecked();
        expect(button('Save Ingredient')).toBeEnabled();
        await act(async () => {});
        expect(separate).toHaveLength(0);
        expect(saves).toHaveLength(0);
      });

      it('is sent in the update itself, with no second request', async () => {
        const separate = refuseAnyShownWrite();
        const saves = acceptUpdate();
        renderForm({
          entry: { id: ENTRY_ID, values: TESTWORT },
          review: { reviewed: false, shown: true },
        });

        fireEvent.click(shownSwitch());
        press('Save Ingredient');

        await waitFor(() => expect(saves).toHaveLength(1));
        expect(saves[0].input).toMatchObject({ shown: false });
        expect(separate).toHaveLength(0);
        await waitFor(() => expect(button('Save Ingredient')).toBeDisabled());
      });

      it('is sent unchanged with an update that did not touch it', async () => {
        const saves = acceptUpdate();
        const { onSaved } = renderForm({
          entry: { id: ENTRY_ID, values: TESTWORT },
          review: { reviewed: false, shown: false },
        });

        type('Name', 'Mockwort');
        press('Save Ingredient');

        await waitFor(() => expect(onSaved).toHaveBeenCalled());
        expect(saves[0].input).toMatchObject({ shown: false });
      });

      it("is sent in the create of an add, the curator's flip winning over the categories rule", async () => {
        const separate = refuseAnyShownWrite();
        const creates = acceptCompendiumCreate();
        renderForm({ review: { reviewed: false } });

        type('Name', 'Testwort');
        choose('Classification', 'None');
        fireEvent.click(shownSwitch());
        expect(shownSwitch()).toBeChecked();
        press('Save Ingredient');

        await waitFor(() => expect(creates).toHaveLength(1));
        expect(creates[0].input).toMatchObject({ shown: true });
        expect(separate).toHaveLength(0);
      });

      it('is sent hidden in the create of an add left as its categories put it', async () => {
        const creates = acceptCompendiumCreate();
        renderForm({ review: { reviewed: false } });

        type('Name', 'Testwort');
        choose('Classification', 'None');
        press('Save Ingredient');

        await waitFor(() => expect(creates).toHaveLength(1));
        expect(creates[0].input).toMatchObject({ shown: false });
      });
    });

    it('shows its values, offers one save, off until something changes, and saves over it, carrying its categories through untouched', async () => {
      const calls = acceptUpdate();
      const { onSaved } = renderEntry();

      expect(textbox('Name')).toHaveValue('Testwort');
      expect(textbox('Formal Name')).toHaveValue('Fixtura testalis');
      expect(screen.getByLabelText('Remove Mockury', { selector: 'button' })).toBeInTheDocument();
      noButton('Save & Add Another');
      expect(button('Save Ingredient')).toBeDisabled();

      type('Name', 'Mockwort');
      expect(button('Save Ingredient')).toBeEnabled();
      press('Save Ingredient');

      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]).toMatchObject({
        id: ENTRY_ID,
        input: {
          name: 'Mockwort',
          nomenclature: 'botanical',
          canonicalName: 'Fixtura testalis',
          celestialBodies: ['Mockury'],
          categoryIds: [CATEGORY_ID],
        },
      });
      expect(calls[0]?.endRedirect).toBeFalsy();
      expect(onSaved).toHaveBeenCalledWith(
        { id: ENTRY_ID, name: 'Mockwort', slug: 'mockwort-fixtura-testalis', revision: 1 },
        'open',
      );
    });

    // Regression: choosing None on an entry that had a formal name blocked Save.
    it('saves an entry reclassified as None, sending the kind and no formal name', async () => {
      const calls = acceptUpdate();
      const { onSaved } = renderEntry();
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

    // Regression: an Unknown entry with no formal name, a picked form and a source for its
    // classification kept Save off after None was chosen. The entry page's pencil passes no Shown
    // flag, so Shown follows the categories; the admin list's path, which passes the saved flag, is
    // tests/e2e/ingredient-classification-none.spec.ts's.
    it('saves a hidden Unknown entry with a picked form reclassified as None, from the entry page, no Shown flag given', async () => {
      const review = { reviewed: false, reviewedAt: null };
      const calls = acceptUpdate();
      const source = {
        value: 'Fixture Almanac',
        link: {
          id: OTHER_ID,
          isGlobal: true,
          kind: 'book' as const,
          title: 'Fixture Almanac',
          authors: null,
          container: null,
        },
        locator: '',
        nameBasis: '' as const,
      };
      const { onSaved } = renderForm({
        entry: {
          id: ENTRY_ID,
          values: {
            ...EMPTY_VALUES,
            name: 'Testwax',
            nomenclature: 'unknown',
            canonicalName: '',
            description: 'A fixture wax.',
            references: [{ ...source, supports: ['nomenclature', 'description'] }],
            variants: [
              {
                ...EMPTY_VARIANT,
                variantId: 'f1e2d3c4-b5a6-4978-8a6b-5c4d3e2f1a0b',
                form: 'Fixture Wax',
                formLink: {
                  id: 'a0b1c2d3-e4f5-4a6b-8c7d-9e0f1a2b3c4d',
                  name: 'Fixture Wax',
                  group: null,
                  icon: null,
                  description: null,
                },
                references: [{ ...source, supports: ['form'] }],
              },
            ],
          },
        },
        review,
      });
      openSections('Identity');
      expect(textbox('Formal Name')).toHaveValue('');
      expect(button('Save Ingredient')).toBeDisabled();

      choose('Classification', 'None');
      expect(button('Save Ingredient')).toBeEnabled();
      press('Save Ingredient');

      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]?.input).toMatchObject({ nomenclature: 'none' });
      await waitFor(() => expect(onSaved).toHaveBeenCalled());
    });

    it('saves a rename near another entry at once, the match named but not itself, and nothing to set aside', async () => {
      const calls = acceptUpdate();
      renderEntry();
      offerDuplicates([
        {
          id: ENTRY_ID,
          name: 'Testwort',
          canonicalName: 'Fixtura testalis',
          slug: 'testwort-fixtura-testalis',
        },
        { id: OTHER_ID, name: 'Testworts', canonicalName: null, slug: 'testworts' },
      ]);
      openSections('Identity');

      type('Name', 'Testworth');
      await act(() => vi.advanceTimersByTimeAsync(DEBOUNCE_MS));
      const warning = screen.getByRole('status', { name: 'Possible Duplicates' });
      await waitFor(() => within(warning).getByRole('link', { name: /^Testworts/ }));
      expect(within(warning).queryByRole('link', { name: /Testwort \(/ })).not.toBeInTheDocument();
      noButton('Create Anyway');

      press('Save Ingredient');
      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]?.input).toMatchObject({ name: 'Testworth' });
      expect(textbox('Name')).toBeValid();
    });

    it('asks before ending another entry’s redirect, sending nothing on Cancel, and again once confirmed', async () => {
      const message =
        '"mockwort-fixtura-testalis" redirects to "Mockwort" (Fixtura vulgaris, root) until 4 April 2027, 00:00 UTC — confirm to end that redirect';
      mockGraphQLError('UpdateCompendiumIngredient', {
        code: 'VALIDATION',
        fieldErrors: [{ path: ['endRedirect'], message }],
      });
      renderEntry();

      type('Name', 'Mockwort');
      press('Save Ingredient');
      await waitFor(() => button('Cancel'));
      fireEvent.click(button('Cancel'));

      noButton('End Redirect & Save');
      expect(button('Save Ingredient')).toBeEnabled();

      press('Save Ingredient');
      await waitFor(() => button('End Redirect & Save'));
      const calls = acceptUpdate();
      fireEvent.click(button('End Redirect & Save'));

      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]).toMatchObject({ id: ENTRY_ID, endRedirect: true });
    });

    it('shows how many covens use the entry once the count has arrived, never before', async () => {
      renderEntry();
      const asked = offerEntryUsers(2);

      fireEvent.click(button('Delete Ingredient'));
      // The question is up and the count has not come: no status stands in its place.
      expect(button('Delete')).toBeVisible();
      const question = screen.getByRole('group', { name: /Delete/ });
      expect(within(question).queryByRole('status')).not.toBeInTheDocument();

      expect(await within(question).findByRole('status')).toHaveTextContent('2');
      expect(asked).toEqual([{ id: ENTRY_ID }]);
    });

    it('deletes it once confirmed, and says why when the delete is refused', async () => {
      const { onDeleted } = renderEntry();
      mockGraphQLError('DeleteCompendiumIngredient', {
        code: 'NOT_FOUND',
        message: 'No such compendium entry',
      });

      fireEvent.click(button('Delete Ingredient'));
      expect(screen.getByRole('group', { name: /Testwort/ })).toBeInTheDocument();
      await act(async () => {
        fireEvent.click(button('Delete'));
      });

      expect(await screen.findByRole('alert')).toBeVisible();
      expect(onDeleted).not.toHaveBeenCalled();

      const calls = acceptDelete();
      fireEvent.click(button('Delete Ingredient'));
      fireEvent.click(button('Delete'));

      await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
      expect(calls).toEqual([{ id: ENTRY_ID }]);
    });
  });

  describe('an entry given to it, in a modal', () => {
    const renderInDialog = () =>
      renderInModal((done) => (
        <IngredientForm
          duplicateHref={duplicateHref}
          workspaceId={null}
          entry={{ id: ENTRY_ID, values: TESTWORT }}
          onSaved={vi.fn()}
          onDeleted={done}
        />
      ));

    it('holds the form while Delete asks, gives it back on Cancel, and deletes on Delete', async () => {
      offerNothing();
      const onClose = renderInDialog();
      expect(textbox('Name').closest('[inert]')).toBeNull();

      press('Delete Ingredient');
      const question = expectAskingOver(textbox('Name'), answer('Cancel'));
      expect(question).toContainElement(button('Delete'));
      press(answer('Cancel'));
      expectAnswered(textbox('Name'), question);
      expect(button('Delete Ingredient')).toHaveFocus();

      const calls = acceptDelete();
      press('Delete Ingredient');
      press('Delete');

      await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
      expect(calls).toEqual([{ id: ENTRY_ID }]);
    });

    it('holds the form while a redirect asks, and gives it back on Cancel', async () => {
      offerNothing();
      mockGraphQLError('UpdateCompendiumIngredient', {
        code: 'VALIDATION',
        fieldErrors: [{ path: ['endRedirect'], message: 'Confirm to end that redirect' }],
      });
      renderInDialog();

      type('Name', 'Mockwort');
      press('Save Ingredient');
      await waitFor(() => button('End Redirect & Save'));

      const question = expectAskingOver(textbox('Name'), answer('Cancel'));
      press(answer('Cancel'));
      expectAnswered(textbox('Name'), question);
      expect(textbox('Name')).toHaveValue('Mockwort');
    });
  });
});
