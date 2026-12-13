import { typedResolver } from '../../lib/typed-resolver';
import { type Resolver } from 'react-hook-form';
import type { SpellStepSend } from './steps/types';
import { isBlankNewInstruction, stepInputOf, stepValueOf, unitIssues } from './steps/values';
import { SpellInput } from '@/modules/grimoire/validation/spell';
import type {
  SpellBuilderField,
  SpellBuilderInput,
  SpellBuilderSpell,
  SpellBuilderValues,
} from './types';
import { plural } from '@/lib/text';
import type { SectionField } from './types';

/** A step's saved id, set by a save's answer: bookkeeping, never a step of the history. */
export const isStepIdName = (name: string): boolean => /^steps\.\d+\.stepId$/.test(name);

export const FIELDS: readonly SpellBuilderField[] = [
  'title',
  'intent',
  'jarDescription',
  'sealWaxColor',
  'moonPhase',
  'dayOfWeek',
  'note',
];

export const SECTIONS = {
  Purpose: ['title', 'intent', 'categoryIds'],
  Jar: ['jarDescription', 'sealWaxColor', 'steps'],
  'When to Work It': ['moonPhase', 'dayOfWeek'],
  Notes: ['note'],
} as const satisfies Record<string, readonly SectionField[]>;

export type SectionName = keyof typeof SECTIONS;

/** Why Save is off as the form opens, before anything is changed. */
export const NOTHING_TO_SAVE = 'Nothing to save yet';

export const SECTION_NAMES = Object.keys(SECTIONS) as SectionName[];

const oneLine = (text: string): string => text.trim().replace(/\s+/g, ' ');

/**
 * A value as its shut section's line reads it, blank for none: categories by name, never an id; the steps as a count
 * of the ingredients laid.
 */
export function lineOfField(
  field: SectionField,
  values: SpellBuilderValues,
  named: (id: string) => string | undefined,
): string {
  switch (field) {
    case 'categoryIds':
      return (values.categoryIds ?? []).flatMap((id) => named(id) ?? []).join(', ');
    case 'steps': {
      const laid = (values.steps ?? []).filter((step) => step.name !== null).length;
      if (laid === 0) return '';
      return `${laid} ${plural(laid, 'ingredient', 'ingredients')}`;
    }
    default:
      return oneLine(values[field] ?? '');
  }
}

export const isField = (key: unknown): key is SpellBuilderField =>
  FIELDS.includes(key as SpellBuilderField);

export function valuesOf(spell?: Partial<SpellBuilderSpell>): SpellBuilderValues {
  return {
    ...(Object.fromEntries(FIELDS.map((field) => [field, spell?.[field] ?? ''])) as Record<
      SpellBuilderField,
      string
    >),
    steps: (spell?.steps ?? []).map(stepValueOf),
    // A new spell starts private: the autosave would otherwise share it seconds after the first
    // keystroke.
    visibility: spell?.visibility ?? 'private',
    status: spell?.status ?? 'draft',
    categoryIds: [...(spell?.categoryIds ?? [])],
  };
}

/**
 * The shared schema's reading of the builder's fields and steps: trimmed, and
 * null for blank, so the form sends what the service will store, and refuses
 * what it would.
 */
const schemaResolver = typedResolver<
  Omit<SpellBuilderValues, 'steps'> & { steps: SpellStepSend[] },
  SpellBuilderInput
>(SpellInput);

/**
 * The unit rule needs the coven's jars, so it is not the schema's: a refused unit is said under
 * `unit`.
 */
export const resolver: Resolver<SpellBuilderValues, unknown, SpellBuilderInput> = async (
  values,
  context,
  options,
) => {
  // A new blank instruction is not checked until a save is asked for (Save
  // or Close), since the autosave leaves it out and says nothing of it.
  const asked = (context as { current: boolean } | undefined)?.current === true;
  const kept = values.steps.flatMap((step, index) =>
    asked || !isBlankNewInstruction(step) ? [index] : [],
  );
  const result = await schemaResolver(
    { ...values, steps: kept.map((index) => stepInputOf(values.steps[index]!)) },
    context,
    options as unknown as Parameters<typeof schemaResolver>[2],
  );
  const issues = unitIssues(values.steps);
  const { steps: checked, ...otherErrors } = result.errors as Record<string, unknown>;
  // The errors name the steps by their place among those checked: back to the form's.
  const found: Record<string, unknown>[] = [];
  if (Array.isArray(checked)) {
    checked.forEach((error: Record<string, unknown>, at: number) => {
      if (error && kept[at] !== undefined) found[kept[at]!] = error;
    });
  }
  if (issues.size === 0 && !found.some(Boolean) && Object.keys(otherErrors).length === 0) {
    return { values: result.values, errors: {} } as Awaited<ReturnType<typeof resolver>>;
  }
  const errors: Record<string, unknown> = { ...otherErrors };
  const steps: Record<string, unknown>[] = [...found];
  for (const [index, message] of issues) {
    steps[index] = { ...steps[index], unit: { type: 'unit', message } };
  }
  return {
    values: {},
    errors: { ...errors, ...(steps.some(Boolean) ? { steps } : {}) },
  } as Awaited<ReturnType<typeof resolver>>;
};

/** Said in the jar's place while a saved spell's steps cannot be read. */
export const STEPS_FAILED =
  "The spell's steps could not be loaded, so nothing can be saved. Reload the page to try again.";

export const RELOAD_FAILED = 'The latest version could not be loaded. Try again.';
