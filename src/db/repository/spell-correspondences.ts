import { or, type SQL, sql } from 'drizzle-orm';
import { fold } from '../../lib/text';
import { parseCorrespondencePick } from '../../lib/correspondence-picks';
import { spellSteps } from '../../modules/grimoire/schema/spell-steps';
import { spells } from '../../modules/grimoire/schema/spells';
import { ingredientDeities } from '../../modules/ingredients/schema/ingredient-deities';
import { ingredients } from '../../modules/ingredients/schema/ingredients';
import { ingredientVariants } from '../../modules/ingredients/schema/ingredient-variants';
import type { Membership } from '@/modules/coven';
import { inTiers } from './predicates';

// The correspondences a spell holds, derived from its steps as the spell's own page derives them: the lists of each step's
// ingredient and of the form the step names, and the ingredient's deities. They are read in raw SQL because one ingredient
// carries several values in a list column, and the ingredient is read with its deleted_at unfiltered (a spell keeps what
// went into its jar, claude-docs/db/spell-visibility.md, "What a spell holds"), within the tiers the proof may read.
// Which spell may be read is the caller's: `readableSpells` and the facet's other filters apply to `spells` outside.

/**
 * A deity's value is its name, so two deities of one name are one value. One place, so keying by the deity's id instead (Greek and
 * Roman Hecate apart, as the spell page does) changes this function alone.
 */
const deityValueOf = (): SQL => sql`${ingredientDeities.name}`;

const LIST_KINDS = [
  ['element', 'elements'],
  ['celestialBody', 'celestialBodies'],
  ['zodiacSign', 'zodiacSigns'],
  ['color', 'colors'],
] as const;

/** One row per spell step, kind and value held, as (`spell_id`, `kind`, `label`, `folded`). */
export function correspondencePairs(membership: Membership, extra?: SQL): SQL {
  const fromLists = LIST_KINDS.flatMap(([kind, key]) => [
    sql`select ${kind}::text as kind, unnest(${ingredients[key]})::text as value`,
    sql`select ${kind}::text as kind, unnest(${ingredientVariants[key]})::text as value`,
  ]);
  const fromDeities = sql`select 'deity'::text as kind, ${deityValueOf()}::text as value
    from ${ingredientDeities}
    where ${ingredientDeities.ingredientId} = ${ingredients.id} and ${ingredientDeities.deletedAt} is null`;
  return sql`select ${spellSteps.spellId} as spell_id, vals.kind as kind, btrim(vals.value) as label, lower(btrim(vals.value)) as folded
    from ${spellSteps}
    inner join ${ingredients} on ${ingredients.id} = ${spellSteps.ingredientId}
    left join ${ingredientVariants} on ${ingredientVariants.id} = ${spellSteps.variantId}
    cross join lateral (${sql.join([...fromLists, fromDeities], sql` union all `)}) as vals
    where ${spellSteps.deletedAt} is null and btrim(vals.value) <> '' and ${inTiers([membership], ingredients)}
      ${extra ? sql`and ${extra}` : sql``}`;
}

/** The spells holding any picked value: one arm of the grimoire's `where`, the picks alternatives. */
export function correspondenceArm(
  membership: Membership,
  picks: readonly string[] | undefined,
): SQL[] {
  const matches = (picks ?? []).flatMap((pick) => {
    const parsed = parseCorrespondencePick(pick);
    return parsed
      ? [sql`(held.kind = ${parsed.kind} and held.folded = ${fold(parsed.value)})`]
      : [];
  });
  // A pick nothing reads lists nothing, never everything.
  if (matches.length === 0) return picks?.length ? [sql`false`] : [];
  const pairs = correspondencePairs(membership, sql`${spellSteps.spellId} = ${spells.id}`);
  return [sql`exists (select 1 from (${pairs}) as held where ${or(...matches)})`];
}
