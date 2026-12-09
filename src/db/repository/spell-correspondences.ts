import { type SQL, sql } from 'drizzle-orm';
import { fold } from '../../lib/text';
import { TYPED_PREFIX, typedPick, typedPickName } from '../../lib/typed-deity';
import { spellSteps } from '../../modules/grimoire/schema/spell-steps';
import { spells } from '../../modules/grimoire/schema/spells';
import { ingredientDeities } from '../../modules/ingredients/schema/ingredient-deities';
import { ingredients } from '../../modules/ingredients/schema/ingredients';
import { ingredientVariants } from '../../modules/ingredients/schema/ingredient-variants';
import { deities, deityTraditions } from '../../modules/vocabulary/schema/deities';
import type { Membership } from '@/modules/coven';
import { inTiers } from './predicates';
import type { GrimoireQuery } from './types';

// The correspondences a spell holds, derived from its steps as the spell's own page derives them: the lists of each step's
// ingredient and of the form the step names, and the ingredient's deities. They are read in raw SQL because one ingredient
// carries several values in a list column, and the ingredient is read with its deleted_at unfiltered (a spell keeps what
// went into its jar, claude-docs/db/spell-visibility.md, "What a spell holds"), within the tiers the proof may read.
// Which spell may be read is the caller's: `readableSpells` and the facet's other filters apply to `spells` outside.

/**
 * The one place a deity's value is decided. An entry linked to a live compendium deity is its own value, its slug, so Greek and
 * Roman Hecate stay apart; it carries the deity's name and tradition. A typed entry, or a link whose deity is soft-deleted, is
 * `typed:<name>`, the name the entry keeps, so it reads as typed text and has no tradition.
 */
const deityBranches = (): SQL[] => [
  sql`select 'deity'::text as kind, ${deities.slug}::text as value, ${deities.name}::text as name, ${deityTraditions.name}::text as tradition
    from ${ingredientDeities}
    inner join ${deities} on ${deities.id} = ${ingredientDeities.deityId} and ${deities.deletedAt} is null
    inner join ${deityTraditions} on ${deityTraditions.id} = ${deities.traditionId}
    where ${ingredientDeities.ingredientId} = ${ingredients.id} and ${ingredientDeities.deletedAt} is null`,
  sql`select 'deity'::text as kind, (${TYPED_PREFIX}::text || btrim(${ingredientDeities.name}))::text as value, btrim(${ingredientDeities.name})::text as name, null::text as tradition
    from ${ingredientDeities}
    where ${ingredientDeities.ingredientId} = ${ingredients.id} and ${ingredientDeities.deletedAt} is null
      and btrim(${ingredientDeities.name}) <> ''
      and not exists (select 1 from ${deities} where ${deities.id} = ${ingredientDeities.deityId} and ${deities.deletedAt} is null)`,
];

/** The five pickers: the query key holding a picker's picks, and the kind of pair it reads. */
export const CORRESPONDENCE_PICKERS = [
  ['celestialBodies', 'celestialBody'],
  ['zodiacSigns', 'zodiacSign'],
  ['deities', 'deity'],
  ['elements', 'element'],
  ['colors', 'color'],
] as const satisfies readonly (readonly [keyof GrimoireQuery, string])[];

const LIST_KINDS = [
  ['element', 'elements'],
  ['celestialBody', 'celestialBodies'],
  ['zodiacSign', 'zodiacSigns'],
  ['color', 'colors'],
] as const;

/**
 * One row per spell step, kind and value held, as (`spell_id`, `kind`, `label`, `folded`, `name`, `tradition`); `name` and
 * `tradition` are set on a linked deity, `name` alone on a typed one.
 */
export function correspondencePairs(membership: Membership, extra?: SQL): SQL {
  const fromLists = LIST_KINDS.flatMap(([kind, key]) => [
    sql`select ${kind}::text as kind, unnest(${ingredients[key]})::text as value, null::text as name, null::text as tradition`,
    sql`select ${kind}::text as kind, unnest(${ingredientVariants[key]})::text as value, null::text as name, null::text as tradition`,
  ]);
  return sql`select ${spellSteps.spellId} as spell_id, vals.kind as kind, btrim(vals.value) as label, lower(btrim(vals.value)) as folded, vals.name as name, vals.tradition as tradition
    from ${spellSteps}
    inner join ${ingredients} on ${ingredients.id} = ${spellSteps.ingredientId}
    left join ${ingredientVariants} on ${ingredientVariants.id} = ${spellSteps.variantId}
    cross join lateral (${sql.join([...fromLists, ...deityBranches()], sql` union all `)}) as vals
    where ${spellSteps.deletedAt} is null and btrim(vals.value) <> '' and ${inTiers([membership], ingredients)}
      ${extra ? sql`and ${extra}` : sql``}`;
}

// A typed deity pick is matched by its name trimmed and ignoring capitals, whatever the spacing after the prefix.
const foldedPick = (kind: string, pick: string): string => {
  const name = kind === 'deity' ? typedPickName(pick) : null;
  return name === null ? fold(pick) : typedPick(fold(name));
};

/** The spells holding any pick of one picker: one arm of the grimoire's `where`, the picks alternatives. */
function pickerArm(
  membership: Membership,
  kind: string,
  picks: readonly string[] | undefined,
): SQL[] {
  if (!picks || picks.length === 0) return [];
  const pairs = correspondencePairs(membership, sql`${spellSteps.spellId} = ${spells.id}`);
  const values = picks.map((pick) => foldedPick(kind, pick));
  return [
    sql`exists (select 1 from (${pairs}) as held where held.kind = ${kind} and held.folded in (${sql.join(
      values.map((value) => sql`${value}`),
      sql`, `,
    )}))`,
  ];
}

/** One arm per picker given, ANDed by the caller: a spell must hold a pick of every picker that has any. */
export function correspondenceArms(membership: Membership, query: GrimoireQuery): SQL[] {
  return CORRESPONDENCE_PICKERS.flatMap(([key, kind]) => pickerArm(membership, kind, query[key]));
}
