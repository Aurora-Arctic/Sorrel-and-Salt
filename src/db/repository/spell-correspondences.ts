import { and, eq, inArray, isNull, ne, not, sql, type SQL } from 'drizzle-orm';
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
import { derivedUnion, existsIn, existsOver } from './select';
import type { ArmJoin, GrimoireQuery, UnionArm } from './types';

/** The five pickers: the query key holding a picker's picks, and the kind of pair it reads. */
export const CORRESPONDENCE_PICKERS = [
  ['celestialBodies', 'celestialBody'],
  ['zodiacSigns', 'zodiacSign'],
  ['deities', 'deity'],
  ['elements', 'element'],
  ['colors', 'color'],
] as const satisfies readonly (readonly [keyof GrimoireQuery, string])[];

export type PickerKind = (typeof CORRESPONDENCE_PICKERS)[number][1];

const LIST_KEYS = {
  element: 'elements',
  celestialBody: 'celestialBodies',
  zodiacSign: 'zodiacSigns',
  color: 'colors',
} as const;

const asText = (value: SQL | null) => sql<string | null>`${value}::text`;

/** Every arm names the same fields, so the union lines up. */
const row = (value: SQL, name: SQL | null = null, tradition: SQL | null = null) => ({
  spellId: spellSteps.spellId,
  value: asText(value).as('value'),
  name: asText(name).as('name'),
  tradition: asText(tradition).as('tradition'),
});

/** The ingredient is joined with its `deleted_at` unfiltered, within the tiers the proof may read, under a live step. */
const arm = (
  membership: Membership,
  fields: UnionArm['fields'],
  joins: ArmJoin[] = [],
  where?: SQL,
): UnionArm => ({
  fields,
  from: spellSteps,
  joins: [
    { type: 'inner', table: ingredients, on: eq(ingredients.id, spellSteps.ingredientId) },
    ...joins,
  ],
  where: and(isNull(spellSteps.deletedAt), inTiers([membership], ingredients), where),
});

const listArms = (membership: Membership, kind: keyof typeof LIST_KEYS): UnionArm[] => {
  const key = LIST_KEYS[kind];
  return [
    arm(membership, row(sql`unnest(${ingredients[key]})`)),
    arm(membership, row(sql`unnest(${ingredientVariants[key]})`), [
      {
        type: 'left',
        table: ingredientVariants,
        on: eq(ingredientVariants.id, spellSteps.variantId),
      },
    ]),
  ];
};

const ofIngredient: ArmJoin = {
  type: 'inner',
  table: ingredientDeities,
  on: and(eq(ingredientDeities.ingredientId, ingredients.id), isNull(ingredientDeities.deletedAt)),
};

/** A live compendium link is valued by its slug, so Greek and Roman Hecate stay apart; a typed or removed one is `typed:<name>`. */
const deityArms = (membership: Membership): UnionArm[] => [
  arm(membership, row(sql`${deities.slug}`, sql`${deities.name}`, sql`${deityTraditions.name}`), [
    ofIngredient,
    {
      type: 'inner',
      table: deities,
      on: and(eq(deities.id, ingredientDeities.deityId), isNull(deities.deletedAt)),
    },
    { type: 'inner', table: deityTraditions, on: eq(deityTraditions.id, deities.traditionId) },
  ]),
  arm(
    membership,
    row(
      sql`${TYPED_PREFIX}::text || btrim(${ingredientDeities.name})`,
      sql`btrim(${ingredientDeities.name})`,
    ),
    [ofIngredient],
    and(
      ne(sql`btrim(${ingredientDeities.name})`, ''),
      not(existsIn(deities, eq(deities.id, ingredientDeities.deityId))),
    ),
  ),
];

/** `name` and `tradition` are set on a linked deity, `name` alone on a typed one. */
export function correspondencePairs(membership: Membership, kind: PickerKind) {
  const [first, second, ...rest] =
    kind === 'deity' ? deityArms(membership) : listArms(membership, kind);
  return derivedUnion('corr', [first, second, ...rest], (union) => ({
    fields: {
      spellId: union.spellId,
      label: sql<string>`btrim(${union.value})`.as('label'),
      folded: sql<string>`lower(btrim(${union.value}))`.as('folded'),
      name: union.name,
      tradition: union.tradition,
    },
    where: ne(sql`btrim(${union.value})`, ''),
  }));
}

// A typed deity pick is matched by its name trimmed and ignoring capitals, whatever the spacing after the prefix.
const foldedPick = (kind: PickerKind, pick: string): string => {
  const name = kind === 'deity' ? typedPickName(pick) : null;
  return name === null ? fold(pick) : typedPick(fold(name));
};

function pickerArm(
  membership: Membership,
  kind: PickerKind,
  picks: readonly string[] | undefined,
): SQL[] {
  if (!picks || picks.length === 0) return [];
  const pairs = correspondencePairs(membership, kind);
  return [
    existsOver(
      pairs,
      and(
        eq(pairs.spellId, spells.id),
        inArray(
          pairs.folded,
          picks.map((pick) => foldedPick(kind, pick)),
        ),
      ),
    ),
  ];
}

export function correspondenceArms(membership: Membership, query: GrimoireQuery): SQL[] {
  return CORRESPONDENCE_PICKERS.flatMap(([key, kind]) => pickerArm(membership, kind, query[key]));
}
