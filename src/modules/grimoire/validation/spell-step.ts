import { z } from 'zod';
import { tidy, trimEnds } from '../../../lib/formats';
import { TEXT_MAX_LENGTH, TITLE_MAX_LENGTH } from '../../../lib/text-limits';
import type { FieldFormat } from '../../../lib/types';
import { quantity, requiredRowId, requiredText } from '../../../lib/validation';
import { UNITS } from '../../ingredients/schema/units';

// Mirrors spell_steps' CHECKs (src/modules/grimoire/schema/spell-steps.ts) one for one, so the database refuses nothing a user
// could have been told about; the CHECK each rule mirrors is named beside it.

// A present-but-blank field is refused (the *_not_blank CHECKs), unlike
// `optionalText`, which reads blank as absent: a step with a blank
// instruction is a mistake, not an empty field.
const present = (message: string, format: FieldFormat = tidy, limit: number = TEXT_MAX_LENGTH) =>
  requiredText(message, format, limit).nullish();

export const SpellStepInput = z
  .object({
    // The step this one is, on an update: kept where it is given, a new step
    // where it is absent, and a saved step left out of the list is removed
    // (claude-docs/db/grimoire.md, "Saving a recipe").
    id: requiredRowId('This step is not one of the spell’s').nullish(),
    body: present('Write the instruction, or remove it', trimEnds),
    ingredientId: requiredRowId('Choose an ingredient from the list').nullish(),
    variantId: requiredRowId('Choose a form from the list').nullish(),
    name: present('Give the ingredient a name', tidy, TITLE_MAX_LENGTH),
    form: present('Give the form a name, or remove it', tidy, TITLE_MAX_LENGTH),
    quantity: quantity('Quantity').nullish(),
    // The units module's list, never a second one here.
    unit: z.enum(UNITS, { error: 'Choose a unit from the list' }).nullish(),
  })
  .superRefine((step, context) => {
    const hasIngredient = step.ingredientId != null;
    const hasName = step.name != null;
    const hasIdentity = hasIngredient || hasName;

    // spell_steps_not_empty
    if (!hasIdentity && step.body == null) {
      context.addIssue({
        code: 'custom',
        message: 'Write an instruction or add an ingredient',
      });
    }
    // spell_steps_one_identity
    if (hasIngredient && hasName) {
      context.addIssue({
        code: 'custom',
        path: ['name'],
        message: 'Choose an ingredient or write a name, not both',
      });
    }
    // spell_steps_variant_with_ingredient: a form id exactly when an id is linked.
    if (hasIngredient !== (step.variantId != null)) {
      context.addIssue({
        code: 'custom',
        path: ['variantId'],
        message: hasIngredient
          ? 'Choose which form of the ingredient'
          : 'A form can only be chosen for a linked ingredient',
      });
    }
    // spell_steps_form_only_on_custom
    if (hasIngredient && step.form != null) {
      context.addIssue({
        code: 'custom',
        path: ['form'],
        message: 'A linked ingredient already names its form',
      });
    }
    // spell_steps_amount_on_ingredient
    if (!hasIdentity) {
      for (const field of ['quantity', 'unit'] as const) {
        if (step[field] != null) {
          context.addIssue({
            code: 'custom',
            path: [field],
            message: 'An amount belongs to an ingredient, so add one or remove this',
          });
        }
      }
    }
  });
