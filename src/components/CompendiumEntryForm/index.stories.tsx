import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { fn } from 'storybook/test';
import { answerOperations } from '../../../.storybook/mock-api';
import { press, useSteps } from '../../../.storybook/press';
import CompendiumEntryForm from '.';
import { EMPTY_VALUES } from '../IngredientForm/values';
import type { CompendiumEntryFormProps } from './types';

const meta = {
  title: 'Ingredients / Compendium Entry Form',
  component: CompendiumEntryForm,
  args: {
    duplicateHref: fn(({ slug }: { slug: string }) => `/curator/compendium?edit=${slug}`),
    onSaved: fn(),
    onCreated: fn(),
    onAutosaved: fn(),
    onDeleted: fn(),
  },
  // Every lookup the form makes on opening answers with nothing, so the fields draw without suggestions.
  beforeEach: ({ msw }) =>
    msw.use(
      answerOperations(({ operationName }) => {
        if (operationName === 'CompendiumEntryUsers') return { compendiumEntryUsers: 0 };
        if (operationName === 'PickerCategories') return { categories: { edges: [] } };
        if (operationName.endsWith('Suggestions') || operationName === 'PossibleDuplicates')
          return {
            [operationName.charAt(0).toLowerCase() + operationName.slice(1)]: { edges: [] },
          };
        return undefined;
      }),
    ),
} satisfies Meta<typeof CompendiumEntryForm>;
export default meta;
type Story = StoryObj<typeof meta>;

const ENTRY: NonNullable<CompendiumEntryFormProps['entry']> = {
  id: '00000000-0000-4000-8000-000000000501',
  revision: 1,
  values: {
    ...EMPTY_VALUES,
    name: 'Testwort',
    nomenclature: 'botanical',
    canonicalName: 'Fixtura testalis',
    description: 'A fixture herb, for the workshop.',
  },
};

export const Default: Story = {};

export const Editing: Story = {
  args: {
    entry: ENTRY,
    review: { reviewed: false },
  },
};

export const WithSourcingScore: Story = {
  args: {
    entry: ENTRY,
    review: { reviewed: false },
    sourcing: {
      score: 38,
      facts: [
        { fact: 'sources', label: '1 Source', points: 10 },
        { fact: 'bestSource', label: 'Best Source: Book', points: 18 },
        { fact: 'nameBacked', label: 'Formal Name Backed: 1 of 1', points: 15 },
        { fact: 'curatorReviewed', label: 'Curator Review: Not Yet', points: 0 },
        { fact: 'formCitesNothing', label: 'Forms Citing Nothing: 1', points: -5 },
      ],
    },
  },
  render: function Render(args) {
    useSteps([() => press('Sources')]);
    return <CompendiumEntryForm {...args} />;
  },
};
