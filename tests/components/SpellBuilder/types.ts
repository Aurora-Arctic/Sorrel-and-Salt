import type { SpellBuilderValues } from '@/components/SpellBuilder/types';
import type { SpellIngredientSuggestionsQuery } from '@/gql/graphql';
import type { Unit } from '@/modules/ingredients/schema/units';
import type { FormGroupIcon } from '@/modules/vocabulary/schema/form-group-icons';

// The builder's steps field alone in a form of its own, for a test that proves one step's behaviour.
// It has no resolver: a refusal said on Save, and the unit rule, are the builder's, so their
// tests render the whole builder.

export type HarnessValues = Pick<SpellBuilderValues, 'steps' | 'categoryIds'>;

// That a save writes ingredient and form ids and never a cupboard entry, and who may save one, is tests/modules/grimoire/services/spell-ingredient-steps.test.ts's.

export type Edge = SpellIngredientSuggestionsQuery['ingredientSuggestions']['edges'][number];

export interface FormSpec {
  id: string;
  form: string;
  icon?: FormGroupIcon | null;
  categories?: string[];
  jar?: Unit;
  held?: number | null;
  threshold?: number | null;
  toxic?: boolean;
  safetyNotes?: string;
}
