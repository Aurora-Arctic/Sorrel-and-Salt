import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expectCountNearLimit } from '../../support/character-count';
import { TITLE_MAX_LENGTH } from '@/lib/text-limits';
import { describe, expect, it, vi } from 'vitest';
import { renderWithQuery } from '../../support/render-with-query';
import GroupedValueForm from '@/components/GroupedValueForm';
import type { GroupedValueFormProps } from '@/components/GroupedValueForm/types';
import type {
  CreateCategoryMutation,
  CreateCategoryMutationVariables,
  CreateDeityMutation,
  CreateDeityMutationVariables,
  CreateIngredientFormValueMutation,
  CreateIngredientFormValueMutationVariables,
  DeleteCategoryMutation,
  UpdateCategoryMutation,
  UpdateCategoryMutationVariables,
  UpdateDeityMutation,
  UpdateDeityMutationVariables,
  UpdateIngredientFormValueMutation,
  UpdateIngredientFormValueMutationVariables,
} from '@/gql/graphql';
import {
  mockGraphQLError,
  mockGraphQLMutation,
  mockGraphQLNoAnswer,
} from '../../support/msw/graphql';
import { NOT_DONE } from '../../support/failure-sentences';
import { ADDING, DELETING, EDITING } from '../../support/grouped-value-form';
import { choose, press, typeIn, undo } from '../../support/interact';
import type { GroupedValueFormSubject } from '../../support/types';
import {
  answer,
  expectAnswered,
  expectAskingOver,
  expectGuardedWaysOut,
  renderInModal,
} from '../../support/discard-guard';

// claude-docs/components/grouped-value-form.md

const CATEGORY_GROUPS = [
  { id: '0b9f0f6e-2f4c-4d7a-9a52-3c1c5b8e6d21', name: 'Fixture Protection' },
  { id: '1c8e1e5d-3e5b-4c6a-8b41-2d0b4a7d5c10', name: 'Fixture Healing' },
];

const CATEGORY = {
  id: '5a0e3c2b-7d6f-4e1a-9b8c-0f1e2d3c4b5a',
  name: 'Testcraft',
  description: 'A category the test holds',
  groupId: CATEGORY_GROUPS[1].id,
};

const FORM_GROUPS = [
  { id: '0b9f0f6e-2f4c-4d7a-9a52-3c1c5b8e6d21', name: 'Fixture Mineral' },
  { id: '1c8e1e5d-3e5b-4c6a-8b41-2d0b4a7d5c10', name: 'Fixture Substance' },
];

const FORM = {
  id: '5a0e3c2b-7d6f-4e1a-9b8c-0f1e2d3c4b5a',
  name: 'Testwort Shard',
  description: 'A form the test holds',
  groupId: FORM_GROUPS[1].id,
};

const TRADITIONS = [
  { id: '0b9f0f6e-2f4c-4d7a-9a52-3c1c5b8e6d21', name: 'Fixtural' },
  { id: '1c8e1e5d-3e5b-4c6a-8b41-2d0b4a7d5c10', name: 'Mockish' },
];

const DEITY = {
  id: '5a0e3c2b-7d6f-4e1a-9b8c-0f1e2d3c4b5a',
  name: 'Testra',
  description: 'A god the test holds',
  groupId: TRADITIONS[1].id,
};

// The shared tests' subject (tests/support/grouped-value-form.tsx): the
// behaviour every kind shares runs on the category alone, and each kind's
// describe below holds only what it changes.
const SUBJECT: GroupedValueFormSubject = {
  kind: 'category',
  noun: 'Category',
  groupLabel: 'Group',
  groups: [CATEGORY_GROUPS[0], CATEGORY_GROUPS[1]],
  value: CATEGORY,
  create: {
    operation: 'CreateCategory',
    data: {
      createCategory: { id: CATEGORY.id, slug: 'testcraft' },
    } satisfies CreateCategoryMutation,
  },
  remove: {
    operation: 'DeleteCategory',
    data: { deleteCategory: CATEGORY.id } satisfies DeleteCategoryMutation,
  },
  slugClash: {
    name: 'Testcraft-Ward',
    message:
      '"Testcraft-Ward" is too close to "Testcraft Ward", which already exists — choose another name',
  },
};

function renderForm(props: Pick<GroupedValueFormProps, 'kind'> & Partial<GroupedValueFormProps>) {
  const onDone = vi.fn();
  renderWithQuery(<GroupedValueForm onDone={onDone} {...props} />);
  return onDone;
}

const name = () => screen.getByRole('textbox', { name: 'Name' });
const description = () => screen.getByRole('textbox', { name: 'Description' });
const group = () => screen.getByRole('combobox', { name: 'Group' });
const chooseGroup = (label: string) => choose('Group', label);

describe('GroupedValueForm, what every kind shares', () => {
  describe('adding', () => {
    it.each(ADDING)('%s', (_, run) => run(SUBJECT));
  });

  describe('editing', () => {
    it.each(EDITING)('%s', (_, run) => run(SUBJECT));
  });

  describe('deleting', () => {
    it.each(DELETING)('%s', (_, run) => run(SUBJECT));
  });
});

// Every way out asks first while the form has changes: the guard's shape is tests/components/Modal's, and this is its wiring.
// A Description keeps its tip only where suggestions match it as well as the name, a flow its label does not say.
describe('GroupedValueForm, its Description tip', () => {
  it.each([
    { kind: 'category', groups: CATEGORY_GROUPS, tip: false },
    { kind: 'form', groups: FORM_GROUPS, tip: true },
  ] as const)('a $kind: tip $tip', ({ kind, groups, tip }) => {
    renderForm({ kind, groups });

    const about = screen.queryByRole('button', { name: 'About Description' });
    if (tip) {
      expect(about).toBeInTheDocument();
      expect(description()).toHaveAccessibleDescription(/\S/);
    } else {
      expect(about).not.toBeInTheDocument();
      expect(description()).not.toHaveAccessibleDescription();
    }
  });
});

// A group field restates its label, so a category's and a form's carry no tip.
describe('GroupedValueForm, its Group field', () => {
  it.each([
    { kind: 'category', groups: CATEGORY_GROUPS },
    { kind: 'form', groups: FORM_GROUPS },
  ] as const)('a $kind: no tip', ({ kind, groups }) => {
    renderForm({ kind, groups });

    expect(screen.getByRole('combobox', { name: 'Group' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'About Group' })).not.toBeInTheDocument();
  });
});

describe('GroupedValueForm, its unsaved changes', () => {
  it('asks before Cancel or Escape discards a change, and closes on Discard Changes', () => {
    const onClose = renderInModal((done) => (
      <GroupedValueForm kind="category" value={CATEGORY} groups={CATEGORY_GROUPS} onDone={done} />
    ));

    expectGuardedWaysOut(onClose, () => typeIn(description(), 'A change'));
  });
});

// The delete's question is asked over the form, as the unsaved changes' is
// : the form inert behind it until it is answered.
describe('GroupedValueForm, its delete question in a modal', () => {
  const renderEdit = () =>
    renderInModal((done) => (
      <GroupedValueForm kind="category" value={CATEGORY} groups={CATEGORY_GROUPS} onDone={done} />
    ));

  it('holds the form while asking, the focus on Cancel, and gives both back on Cancel', () => {
    const onClose = renderEdit();
    expect(name().closest('[inert]')).toBeNull();

    press('Delete Category');

    const question = expectAskingOver(name(), answer('Cancel'));
    expect(question).toContainElement(screen.getByRole('button', { name: 'Delete' }));
    press(answer('Cancel'));
    expectAnswered(name(), question);
    expect(screen.getByRole('button', { name: 'Delete Category' })).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();
  });

  // Escape keeps what it did when the question stood in place of the buttons: with nothing changed it closes the modal;
  // with a change the unsaved changes' question takes the delete's place, and Keep Editing brings the delete's back.
  it('closes on Escape with nothing changed, and asks about a change first', () => {
    const onClose = renderEdit();
    const escape = () =>
      fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));

    typeIn(description(), 'A change');
    press('Delete Category');
    escape();
    expect(screen.getByRole('button', { name: 'Keep Editing' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    press('Keep Editing');
    expectAskingOver(name(), answer('Cancel'));
    expect(onClose).not.toHaveBeenCalled();

    typeIn(description(), CATEGORY.description);
    escape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // The refusal is drawn at the top of a dialog scrolled down to its buttons: the focus going to it
  // is what brings it into view. The question going away hands the focus back to the delete button
  // first, so the refusal has to take it after that.
  it("moves the focus to a refused delete's refusal, not back to the delete button", async () => {
    mockGraphQLError('DeleteCategory', {
      code: 'IN_USE',
      heldBy: { categories: ['testcraft'] },
      message: '"Testcraft" is filed on 1 compendium entry — Testwort. Take it off it first.',
    });
    renderEdit();

    press('Delete Category');
    // Precondition: the question has the focus, so it is the question going away that hands it back.
    expect(answer('Cancel')).toHaveFocus();
    press('Delete');

    const alert = await screen.findByRole('alert');
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    await waitFor(() => expect(alert).toHaveFocus());
  });

  it("moves the focus to a refused delete's refusal past a field an earlier save marked", async () => {
    mockGraphQLError('UpdateCategory', {
      code: 'VALIDATION',
      fieldErrors: [{ path: ['name'], message: 'Too close to another' }],
    });
    mockGraphQLError('DeleteCategory', { code: 'FORBIDDEN', message: 'Not allowed today' });
    renderEdit();
    typeIn(description(), 'A change');
    press('Save Category');
    // Precondition: a field is still marked invalid when the delete is refused.
    await waitFor(() => expect(name()).toHaveAttribute('aria-invalid', 'true'));

    press('Delete Category');
    press('Delete');

    const alert = await screen.findByRole('alert');
    expect(name()).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(alert).toHaveFocus());
  });

  it("moves the focus to a refused save's refusal said above the fields", async () => {
    mockGraphQLError('UpdateCategory', { code: 'FORBIDDEN', message: 'Not allowed today' });
    renderEdit();

    typeIn(description(), 'A change');
    press('Save Category');

    const alert = await screen.findByRole('alert');
    // Precondition: Save is still live, so nothing but this form moves the focus off it.
    expect(screen.getByRole('button', { name: 'Save Category' })).toBeEnabled();
    await waitFor(() => expect(alert).toHaveFocus());
  });

  it('leaves the focus on the error summary when a refused save marks a field', async () => {
    mockGraphQLError('UpdateCategory', {
      code: 'VALIDATION',
      fieldErrors: [
        { path: ['name'], message: 'Too close to another' },
        { path: [], message: 'Something about the whole form' },
      ],
    });
    renderEdit();

    typeIn(description(), 'A change');
    press('Save Category');

    const summary = await screen.findByRole('group', { name: 'There Is a Problem' });
    expect(name()).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(summary).toHaveFocus());
    // Lets any later effect that would move the focus run, then asks again.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(summary).toHaveFocus();
  });
});

describe('GroupedValueForm, a category', () => {
  const renderCategory = (props: Partial<GroupedValueFormProps> = {}) =>
    renderForm({ kind: 'category', groups: CATEGORY_GROUPS, ...props });

  describe('adding', () => {
    it('creates the category from what was entered, then is done', async () => {
      const calls: CreateCategoryMutationVariables[] = [];
      mockGraphQLMutation<CreateCategoryMutation, CreateCategoryMutationVariables>(
        'CreateCategory',
        (variables) => {
          calls.push(variables);
          return { createCategory: { id: CATEGORY.id, slug: 'testcraft' } };
        },
      );
      const onDone = renderCategory();

      typeIn(name(), 'Testcraft');
      typeIn(description(), 'A category the test made');
      chooseGroup('Fixture Healing');
      press('Save Category');

      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
      expect(calls).toEqual([
        {
          input: {
            name: 'Testcraft',
            description: 'A category the test made',
            groupId: CATEGORY_GROUPS[1].id,
          },
        },
      ]);
    });
  });

  describe('editing', () => {
    it('saves the whole category under its id, then is done', async () => {
      const calls: UpdateCategoryMutationVariables[] = [];
      mockGraphQLMutation<UpdateCategoryMutation, UpdateCategoryMutationVariables>(
        'UpdateCategory',
        (variables) => {
          calls.push(variables);
          return { updateCategory: { id: CATEGORY.id, slug: 'testcraft-renamed' } };
        },
      );
      const onDone = renderCategory({ value: CATEGORY });

      typeIn(name(), 'Testcraft Renamed');
      press('Save Category');

      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
      expect(calls).toEqual([
        {
          id: CATEGORY.id,
          input: {
            name: 'Testcraft Renamed',
            description: 'A category the test holds',
            groupId: CATEGORY_GROUPS[1].id,
          },
        },
      ]);
    });
  });

  describe('deleting', () => {
    it('shows the refusal of a category still in the compendium, and stays open', async () => {
      mockGraphQLError('DeleteCategory', {
        code: 'FORBIDDEN',
        message: '"Testcraft" is filed on 1 compendium entry — Testwort. Take it off it first.',
      });
      const onDone = renderCategory({ value: CATEGORY });

      press('Delete Category');
      press('Delete');

      expect(await screen.findByRole('alert')).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Delete Category' })).toBeInTheDocument();
      expect(onDone).not.toHaveBeenCalled();
      // A refusal that names no entries' filter has nothing to link to.
      expect(within(screen.getByRole('alert')).queryByRole('link')).not.toBeInTheDocument();
    });

    it('links an in-use refusal to the compendium list of exactly the entries holding the category', async () => {
      mockGraphQLError('DeleteCategory', {
        code: 'IN_USE',
        heldBy: { categories: ['testcraft'] },
        message:
          '"Testcraft" is filed on 4 compendium entries — Testwort, Testcap, Testroot and 1 more. Take it off them first.',
      });
      renderCategory({ value: CATEGORY });

      press('Delete Category');
      press('Delete');

      const alert = await screen.findByRole('alert');
      expect(within(alert).getByRole('link', { name: 'See All' })).toHaveAttribute(
        'href',
        '/curator/compendium?categories=testcraft',
      );
    });

    it('drops the link once a later refusal replaces the in-use one', async () => {
      mockGraphQLError('DeleteCategory', {
        code: 'IN_USE',
        heldBy: { categories: ['testcraft'] },
        message: '"Testcraft" is filed on 1 compendium entry — Testwort. Take it off it first.',
      });
      renderCategory({ value: CATEGORY });
      press('Delete Category');
      press('Delete');
      // Precondition: the first refusal carries the link.
      expect(within(await screen.findByRole('alert')).getByRole('link')).toBeVisible();

      mockGraphQLError('DeleteCategory', { code: 'FORBIDDEN', message: 'Not allowed today' });
      press('Delete Category');
      press('Delete');

      const alert = await screen.findByText('Not allowed today');
      expect(
        within(alert.closest('[role="alert"]') as HTMLElement).queryByRole('link'),
      ).not.toBeInTheDocument();
    });
  });
});

describe('GroupedValueForm, a form', () => {
  const renderFormKind = (props: Partial<GroupedValueFormProps> = {}) =>
    renderForm({ kind: 'form', groups: FORM_GROUPS, ...props });
  const saveForm = () => screen.getByRole('button', { name: 'Save Form' });

  describe('adding', () => {
    it('creates the form from what was entered, then is done', async () => {
      const calls: CreateIngredientFormValueMutationVariables[] = [];
      mockGraphQLMutation<
        CreateIngredientFormValueMutation,
        CreateIngredientFormValueMutationVariables
      >('CreateIngredientFormValue', (variables) => {
        calls.push(variables);
        return {
          createIngredientFormValue: { id: FORM.id, slug: 'testwort-shard-fixture-mineral' },
        };
      });
      const onDone = renderFormKind();

      typeIn(name(), 'Testwort Shard');
      // Nothing is renamed on a new form, so Save carries no rename note.
      expect(saveForm()).toHaveAccessibleDescription('');
      typeIn(description(), 'A form the test made');
      chooseGroup('Fixture Mineral');
      press('Save Form');

      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
      expect(calls).toEqual([
        {
          input: {
            name: 'Testwort Shard',
            description: 'A form the test made',
            groupId: FORM_GROUPS[0].id,
          },
        },
      ]);
    });

    it("lands the server's group refusal beside Group, and a pathless one above the fields", async () => {
      mockGraphQLError('CreateIngredientFormValue', {
        code: 'VALIDATION',
        fieldErrors: [
          { path: ['groupId'], message: 'No live group has that id' },
          { path: [], message: 'Something about the whole form' },
        ],
      });
      renderFormKind();

      typeIn(name(), 'Testwort Shard');
      typeIn(description(), 'Grouped');
      chooseGroup('Fixture Mineral');
      press('Save Form');

      expect(await screen.findByRole('alert')).toBeVisible();
      expect(group()).toHaveAttribute('aria-invalid', 'true');
      expect(group()).toHaveAccessibleDescription(/\S/);
    });
  });

  describe('editing', () => {
    it('saves the whole form under its id, then is done', async () => {
      const calls: UpdateIngredientFormValueMutationVariables[] = [];
      mockGraphQLMutation<
        UpdateIngredientFormValueMutation,
        UpdateIngredientFormValueMutationVariables
      >('UpdateIngredientFormValue', (variables) => {
        calls.push(variables);
        return { updateIngredientFormValue: { id: FORM.id, slug: 'testwort-sliver' } };
      });
      const onDone = renderFormKind({ value: FORM });

      typeIn(name(), 'Testwort Sliver');
      press('Save Form');

      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
      expect(calls).toEqual([
        {
          id: FORM.id,
          input: {
            name: 'Testwort Sliver',
            description: 'A form the test holds',
            groupId: FORM_GROUPS[1].id,
          },
        },
      ]);
    });

    // A rename carries onto every compendium entry that picked the form.
    it('describes Save by the rename note once the name changes, and only then', () => {
      renderFormKind({ value: FORM });

      expect(saveForm()).toHaveAccessibleDescription('');
      typeIn(description(), 'Described again');
      expect(saveForm()).toHaveAccessibleDescription('');

      typeIn(name(), 'Testwort Sliver');
      expect(saveForm()).toHaveAccessibleDescription(/\S/);

      typeIn(name(), 'Testwort Shard');
      expect(saveForm()).toHaveAccessibleDescription('');
    });
  });

  describe('deleting', () => {
    it('shows the refusal of a form a compendium entry picks, and stays open', async () => {
      mockGraphQLError('DeleteIngredientFormValue', {
        code: 'FORBIDDEN',
        message:
          '"Testwort Shard" is the form of 1 compendium entry — Testwort. Change its form first.',
      });
      const onDone = renderFormKind({ value: FORM });

      press('Delete Form');
      press('Delete');

      expect(await screen.findByRole('alert')).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Delete Form' })).toBeInTheDocument();
      expect(onDone).not.toHaveBeenCalled();
    });
  });
});

// A deity's input names its group `traditionId`, so the form sends
// that and lands a refusal pathed to it beside Tradition.
describe('GroupedValueForm, a deity', () => {
  const renderDeity = (props: Partial<GroupedValueFormProps> = {}) =>
    renderForm({ kind: 'deity', groups: TRADITIONS, ...props });
  const tradition = () => screen.getByRole('combobox', { name: 'Tradition' });
  const saveDeity = () => screen.getByRole('button', { name: 'Save Deity' });

  it('creates the deity with its tradition as `traditionId`, then is done', async () => {
    const calls: CreateDeityMutationVariables[] = [];
    mockGraphQLMutation<CreateDeityMutation, CreateDeityMutationVariables>(
      'CreateDeity',
      (variables) => {
        calls.push(variables);
        return { createDeity: { id: DEITY.id, slug: 'testra-fixtural' } };
      },
    );
    const onDone = renderDeity();

    typeIn(name(), 'Testra');
    typeIn(description(), 'A god the test made');
    fireEvent.click(tradition());
    fireEvent.click(
      within(screen.getByRole('listbox', { name: 'Tradition choices' })).getByRole('option', {
        name: 'Fixtural',
      }),
    );
    press('Save Deity');

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(calls).toEqual([
      {
        input: {
          name: 'Testra',
          description: 'A god the test made',
          traditionId: TRADITIONS[0].id,
          otherNames: [],
        },
      },
    ]);
  });

  it('saves a rename under its id, Save first described by the rename note', async () => {
    const calls: UpdateDeityMutationVariables[] = [];
    mockGraphQLMutation<UpdateDeityMutation, UpdateDeityMutationVariables>(
      'UpdateDeity',
      (variables) => {
        calls.push(variables);
        return { updateDeity: { id: DEITY.id, slug: 'mockra-mockish' } };
      },
    );
    const onDone = renderDeity({ value: DEITY });

    expect(tradition()).toHaveValue('Mockish');
    expect(saveDeity()).toHaveAccessibleDescription('');
    typeIn(name(), 'Mockra');
    expect(saveDeity()).toHaveAccessibleDescription(/\S/);
    press('Save Deity');

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(calls).toEqual([
      {
        id: DEITY.id,
        input: {
          name: 'Mockra',
          description: 'A god the test holds',
          traditionId: TRADITIONS[1].id,
          otherNames: [],
        },
      },
    ]);
  });

  // A deity's other names, a list as an entry's common names are.
  describe('its Other Names', () => {
    const otherNames = () => screen.getByRole('group', { name: 'Other Names' });
    const box = () => screen.getByRole('combobox', { name: 'Other Name' });
    const listed = () =>
      within(otherNames())
        .queryAllByRole('button', { name: /^Remove / })
        .map((button) => button.getAttribute('aria-label'));
    const addName = (text: string) => {
      typeIn(box(), text);
      press('Add Other Name');
    };

    it("is a deity's alone", () => {
      renderForm({ kind: 'category', groups: CATEGORY_GROUPS });

      expect(screen.queryByRole('group', { name: 'Other Names' })).not.toBeInTheDocument();
    });

    it('opens on the names the deity holds, and saves the list as it is left', async () => {
      const calls: UpdateDeityMutationVariables[] = [];
      mockGraphQLMutation<UpdateDeityMutation, UpdateDeityMutationVariables>(
        'UpdateDeity',
        (variables) => {
          calls.push(variables);
          return { updateDeity: { id: DEITY.id, slug: 'testra-mockish' } };
        },
      );
      const onDone = renderDeity({ value: { ...DEITY, otherNames: ['Testrina', 'Tess'] } });

      expect(listed()).toEqual(['Remove Testrina', 'Remove Tess']);
      expect(saveDeity()).toBeDisabled();
      press('Remove Testrina');
      addName('Testrix');
      press('Save Deity');

      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
      expect(calls).toEqual([
        {
          id: DEITY.id,
          input: {
            name: 'Testra',
            description: 'A god the test holds',
            traditionId: TRADITIONS[1].id,
            otherNames: ['Tess', 'Testrix'],
          },
        },
      ]);
    });

    it("refuses at the box a name the list holds, or the deity's own name", async () => {
      renderDeity({ value: { ...DEITY, otherNames: ['Testrina'] } });

      addName('testrina');
      await waitFor(() => expect(box()).toHaveAccessibleDescription(/already listed/));
      typeIn(box(), 'Testra');
      press('Add Other Name');
      await waitFor(() => expect(box()).toHaveAccessibleDescription(/already the name/));

      expect(listed()).toEqual(['Remove Testrina']);
    });

    it("lands the server's refusal of one name on that name, naming the deity holding it", async () => {
      mockGraphQLError('UpdateDeity', {
        code: 'VALIDATION',
        fieldErrors: [{ path: ['otherNames', 1], message: 'Mockra already has this other name' }],
      });
      const onDone = renderDeity({ value: { ...DEITY, otherNames: ['Testrina'] } });

      addName('Mockrina');
      press('Save Deity');

      await waitFor(() =>
        expect(box()).toHaveAccessibleDescription(/Mockrina: Mockra already has this other name/),
      );
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(onDone).not.toHaveBeenCalled();
    });
  });

  it("lands the server's `traditionId` refusal beside Tradition", async () => {
    mockGraphQLError('UpdateDeity', {
      code: 'VALIDATION',
      fieldErrors: [{ path: ['traditionId'], message: 'Choose a tradition' }],
    });
    renderDeity({ value: DEITY });

    typeIn(name(), 'Mockra');
    press('Save Deity');

    await waitFor(() => expect(tradition()).toHaveAttribute('aria-invalid', 'true'));
    expect(tradition()).toHaveAccessibleDescription(/\S/);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the refusal of a deity a compendium entry picks, and stays open', async () => {
    mockGraphQLError('DeleteDeity', {
      code: 'FORBIDDEN',
      message:
        '"Testra" is among the deities of 1 compendium entry — Testwort. Take it off its deities first.',
    });
    const onDone = renderDeity({ value: DEITY });

    press('Delete Deity');
    expect(screen.getByText(/Testra/)).toBeInTheDocument();
    press('Delete');

    expect(await screen.findByRole('alert')).toBeVisible();
    expect(onDone).not.toHaveBeenCalled();
  });
});

// The flat kinds: a celestial body or a zodiac sign has no group, so the form asks for none and sends none.
// What every kind shares runs on the category above; each flat kind gets only what it changes, its three mutations (claude-docs/testing/layer-ownership.md, rule 5).
const FLAT = [
  { kind: 'celestialBody', type: 'CelestialBody', noun: 'Celestial Body' },
  { kind: 'zodiacSign', type: 'ZodiacSign', noun: 'Zodiac Sign' },
] as const;

const FLAT_VALUE = {
  id: '5a0e3c2b-7d6f-4e1a-9b8c-0f1e2d3c4b5a',
  name: 'Testwort Star',
  description: 'A value the test holds',
};

describe.each(FLAT)('GroupedValueForm, the flat kind $kind', ({ kind, type: mutation, noun }) => {
  it(`creates through create${mutation}, with no group asked for or sent, then is done`, async () => {
    const calls: unknown[] = [];
    mockGraphQLMutation(`Create${mutation}`, (variables) => {
      calls.push(variables);
      return { [`create${mutation}`]: { id: FLAT_VALUE.id } };
    });
    const onDone = renderForm({ kind });

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    typeIn(name(), ' Testwort Star ');
    typeIn(description(), 'A value the test made');
    press(`Save ${noun}`);

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(calls).toEqual([
      { input: { name: 'Testwort Star', description: 'A value the test made' } },
    ]);
  });

  it(`saves an edit whole under its id through update${mutation}`, async () => {
    const calls: unknown[] = [];
    mockGraphQLMutation(`Update${mutation}`, (variables) => {
      calls.push(variables);
      return { [`update${mutation}`]: { id: FLAT_VALUE.id } };
    });
    const onDone = renderForm({ kind, value: FLAT_VALUE });

    typeIn(name(), 'Testwort Comet');
    press(`Save ${noun}`);

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(calls).toEqual([
      {
        id: FLAT_VALUE.id,
        input: { name: 'Testwort Comet', description: 'A value the test holds' },
      },
    ]);
  });

  it(`deletes on confirmation through delete${mutation}, then is done`, async () => {
    const calls: unknown[] = [];
    mockGraphQLMutation(`Delete${mutation}`, (variables) => {
      calls.push(variables);
      return { [`delete${mutation}`]: FLAT_VALUE.id };
    });
    const onDone = renderForm({ kind, value: FLAT_VALUE });

    press(`Delete ${noun}`);
    press('Delete');

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(calls).toEqual([{ id: FLAT_VALUE.id }]);
  });
});

// A save or delete with no answer names the kind's own noun; the path every kind shares is the rows above,
// so each kind runs only the sentence it changes (claude-docs/testing/layer-ownership.md, rule 5).
const NO_ANSWER = [
  {
    kind: 'category',
    mutation: 'Category',
    noun: 'Category',
    value: CATEGORY,
    groups: CATEGORY_GROUPS,
  },
  { kind: 'form', mutation: 'IngredientFormValue', noun: 'Form', value: FORM, groups: FORM_GROUPS },
  { kind: 'deity', mutation: 'Deity', noun: 'Deity', value: DEITY, groups: TRADITIONS },
  {
    kind: 'celestialBody',
    mutation: 'CelestialBody',
    noun: 'Celestial Body',
    value: FLAT_VALUE,
    groups: undefined,
  },
  {
    kind: 'zodiacSign',
    mutation: 'ZodiacSign',
    noun: 'Zodiac Sign',
    value: FLAT_VALUE,
    groups: undefined,
  },
] as const;

describe.each(NO_ANSWER)(
  'GroupedValueForm, a $kind with no answer',
  ({ kind, mutation, noun, value, groups }) => {
    it('says the value was not saved when the save got no answer', async () => {
      mockGraphQLNoAnswer(`Update${mutation}`);
      const onDone = renderForm({ kind, value, groups });

      typeIn(description(), 'A changed description');
      press(`Save ${noun}`);

      expect(await screen.findByRole('alert')).toHaveTextContent(NOT_DONE.groupedValueSaved[kind]);
      expect(onDone).not.toHaveBeenCalled();
    });

    it('says the value was not deleted when the delete got no answer', async () => {
      mockGraphQLNoAnswer(`Delete${mutation}`);
      const onDone = renderForm({ kind, value, groups });

      press(`Delete ${noun}`);
      press('Delete');

      expect(await screen.findByRole('alert')).toHaveTextContent(
        NOT_DONE.groupedValueDeleted[kind],
      );
      expect(onDone).not.toHaveBeenCalled();
    });
  },
);

// Undo and redo: the hook is tested in tests/components/Field; this
// is its wiring, and where it is switched off.
describe('GroupedValueForm, its undo and redo', () => {
  const saveCategory = () => screen.getByRole('button', { name: 'Save Category' });

  it('undoes a group pick back to the saved one, and Save goes off with it', () => {
    renderForm({ kind: 'category', value: CATEGORY, groups: CATEGORY_GROUPS });
    expect(saveCategory()).toBeDisabled();
    chooseGroup(CATEGORY_GROUPS[0].name);
    expect(group()).toHaveValue(CATEGORY_GROUPS[0].name);
    expect(saveCategory()).toBeEnabled();

    undo();

    expect(group()).toHaveValue(CATEGORY_GROUPS[1].name);
    expect(saveCategory()).toBeDisabled();
  });

  it('has Undo and Redo buttons, off with nothing to do, that act on a click', () => {
    renderForm({ kind: 'category', value: CATEGORY, groups: CATEGORY_GROUPS });
    const undoButton = () => screen.getByRole('button', { name: 'Undo' });
    const redoButton = () => screen.getByRole('button', { name: 'Redo' });
    expect(undoButton()).toBeDisabled();
    expect(redoButton()).toBeDisabled();
    typeIn(name(), 'Testcraft Two');
    expect(undoButton()).toBeEnabled();

    press(undoButton());
    expect(name()).toHaveValue(CATEGORY.name);
    expect(redoButton()).toBeEnabled();

    press(redoButton());
    expect(name()).toHaveValue('Testcraft Two');
  });

  it('undoes nothing while the unsaved changes question is up', () => {
    renderInModal((done) => (
      <GroupedValueForm kind="category" value={CATEGORY} groups={CATEGORY_GROUPS} onDone={done} />
    ));
    typeIn(name(), 'Testcraft Two');
    press('Cancel');
    expectAskingOver(name(), screen.getByRole('button', { name: 'Keep Editing' }));

    undo();

    expect(name()).toHaveValue('Testcraft Two');
    press('Keep Editing');
    undo();
    expect(name()).toHaveValue(CATEGORY.name);
  });

  it('undoes nothing while the delete question is up', () => {
    renderInModal((done) => (
      <GroupedValueForm kind="category" value={CATEGORY} groups={CATEGORY_GROUPS} onDone={done} />
    ));
    typeIn(name(), 'Testcraft Two');
    press('Delete Category');
    expectAskingOver(name(), answer('Cancel'));

    undo();

    expect(name()).toHaveValue('Testcraft Two');
  });

  it('puts its buttons in the modal header', () => {
    renderInModal((done) => (
      <GroupedValueForm kind="category" value={CATEGORY} groups={CATEGORY_GROUPS} onDone={done} />
    ));

    expect(screen.getByRole('button', { name: 'Undo' }).closest('form')).toBeNull();
  });
});

describe('GroupedValueForm’s character counts', () => {
  it('counts down to the name’s limit as it nears it', () => {
    renderForm({ kind: 'category', groups: CATEGORY_GROUPS });

    expectCountNearLimit(name(), TITLE_MAX_LENGTH);
  });
});
