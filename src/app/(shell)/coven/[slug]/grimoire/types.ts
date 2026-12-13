import type { RecipeStep } from '@/components/SpellRecipe/types';
import type { SpellStepView } from '@/modules/grimoire';
import type { CardCategory } from '@/components/IngredientCard/types';

export interface RecipeRead {
  steps: RecipeStep[];
  views: SpellStepView[];
  categories: CardCategory[];
  lastEdit: { by: string | null; at: string };
}
