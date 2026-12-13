import { z } from 'zod';
import { tidy, trimEnds } from '../../../lib/formats';
import { CATEGORY_ID_LIMIT, TITLE_MAX_LENGTH } from '../../../lib/text-limits';
import { cappedList, isRowId, optionalText } from '../../../lib/validation';
import { SPELL_STEP_LIMIT } from './limits';
import type { SpellStatus } from '../types';
import { SpellStepInput } from './spell-step';
import { STATUSES, VISIBILITIES, VISIBILITY_MESSAGE } from './visibility';
import type { StepIdentity } from './types';

// A spell as the builder and the mutation both read it. Pure: it imports no
// server-only module, so the form runs the same schema the service does
// (claude-docs/validation.md).

const spellSteps = cappedList(SpellStepInput, SPELL_STEP_LIMIT);

// Kept apart from the rule below because Zod will not extend a schema that
// already carries a refinement, and the update input extends this one.
const SpellFields = z.object({
  // Required once the spell is complete (see `titleRule`).
  title: optionalText(tidy, TITLE_MAX_LENGTH),
  intent: optionalText(trimEnds),
  jarDescription: optionalText(trimEnds),
  sealWaxColor: optionalText(),
  moonPhase: optionalText(),
  dayOfWeek: optionalText(),
  // `public` is deferred with the notes subsystem (§13).
  visibility: z.enum(VISIBILITIES, { error: VISIBILITY_MESSAGE }).optional(),
  // Left out means the column's default on create, and unchanged on update.
  status: z.enum(STATUSES, { error: 'Choose draft or complete' }).optional(),
  note: optionalText(trimEnds),
  steps: spellSteps.default([]),
  // The assigned categories, never the derived ones. The whole set when given; left out, unchanged on update and none on create.
  categoryIds: cappedList(z.string().trim(), CATEGORY_ID_LIMIT).optional(),
});

// Each category is an id. A repeat is not refused: a category is a chip, on
// or off, so one sent twice is one, and the service writes it once.
function categoryRule(spell: { categoryIds?: string[] }, context: z.RefinementCtx) {
  spell.categoryIds?.forEach((id, index) => {
    // Not a uuid names nothing, and would be a driver error at the comparison.
    if (!isRowId(id)) {
      context.addIssue({
        code: 'custom',
        path: ['categoryIds', index],
        message: 'No such category',
      });
    }
  });
}

// Mirrors the unique index over a jar's live custom names, case aside (spell_steps_spell_id_custom_name_unique), and refuses a
// step named twice so it does not reach the user as a database error. A linked form may repeat.
function distinctSteps(spell: { steps?: StepIdentity[] }, context: z.RefinementCtx) {
  const seen = { id: new Set<string>(), name: new Set<string>() };
  const flag = (index: number, field: string, message: string) =>
    context.addIssue({ code: 'custom', path: ['steps', index, field], message });
  spell.steps?.forEach((step, index) => {
    if (step.id != null) {
      if (seen.id.has(step.id)) flag(index, 'id', 'This step is already in the spell.');
      seen.id.add(step.id);
    }
    if (step.ingredientId == null && step.name != null) {
      const name = step.name.toLowerCase();
      if (seen.name.has(name)) flag(index, 'name', 'This ingredient is already in the jar.');
      seen.name.add(name);
    }
  });
}

const COMPLETE_NEEDS_TITLE = 'Give the spell a title before marking it complete';

// Mirrors the database CHECK `status <> 'complete' OR title IS NOT NULL`, so the
// database never refuses what validation passed. A draft saved as the member
// types may have no title yet.
function titleRule(
  spell: { title?: string | null; status?: SpellStatus },
  context: z.RefinementCtx,
) {
  if (spell.status === 'complete' && spell.title == null) {
    context.addIssue({
      code: 'custom',
      path: ['title'],
      message: COMPLETE_NEEDS_TITLE,
    });
  }
}

export const SpellInput = SpellFields.superRefine(titleRule)
  .superRefine(distinctSteps)
  .superRefine(categoryRule);

// An update names the revision it was written against so a save over someone else's change is caught; null overwrites.
// A field left out is unchanged and a null clears it; steps are the whole recipe when given (claude-docs/db/grimoire.md, "Saving a recipe").
export const UpdateSpellInput = SpellFields.extend({
  steps: spellSteps.optional(),
  expectedRevision: z
    .number({ error: 'Expected revision must be a number or null' })
    .int({ error: 'Expected revision must be a whole number' })
    .positive({ error: 'Expected revision must be at least 1' })
    .nullable(),
})
  .superRefine(titleRule)
  .superRefine(distinctSteps)
  .superRefine(categoryRule);
