import { FormProvider, useForm } from 'react-hook-form';
import { SpellSteps } from '@/components/SpellBuilder/steps';
import { stepValueOf } from '@/components/SpellBuilder/steps/values';
import type { SpellBuilderSpell } from '@/components/SpellBuilder/types';
import { offerCategories } from '../../support/msw/ingredient-lookups';
import { renderWithQuery } from '../../support/render-with-query';
import type { HarnessValues } from './types';

export function renderSpellSteps({
  steps = [],
  categoryIds = [],
  categories = [],
}: {
  /** Saved steps the jar opens with, closed as a saved spell's are. */
  steps?: SpellBuilderSpell['steps'];
  /** The spell's own categories, which the picker sorts and filters by. */
  categoryIds?: string[];
  categories?: Parameters<typeof offerCategories>[0];
} = {}) {
  offerCategories(categories);
  const Harness = () => {
    const methods = useForm<HarnessValues>({
      defaultValues: { steps: steps.map(stepValueOf), categoryIds },
    });
    return (
      <FormProvider {...methods}>
        <SpellSteps workspaceId="w1" />
      </FormProvider>
    );
  };
  return renderWithQuery(<Harness />);
}
