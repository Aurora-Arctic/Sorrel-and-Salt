import type { SeedCompendiumEntry, SeedWork, SeedCompendiumVariant } from '../types';
import type { ingredients } from '../../../modules/ingredients/schema/ingredients';
import type { ingredientVariants } from '../../../modules/ingredients/schema/ingredient-variants';
import type { ingredientFolkNames } from '../../../modules/ingredients/schema/ingredient-folk-names';
import type { ingredientDeities } from '../../../modules/ingredients/schema/ingredient-deities';
import type { ingredientCategories } from '../../../modules/ingredients/schema/ingredient-categories';
import type { ingredientSubstitutes } from '../../../modules/ingredients/schema/ingredient-substitutes';
import type { referenceLinks } from '../../../modules/ingredients/schema/reference-links';
import type { Picks, SubstituteTarget, PickedVariant, Citing } from './types';
import type { variantColumns, categoryRows, substituteRows } from './rows';

/** One approved entry file as the seed takes it. */
export interface SeedItem {
  entry: SeedCompendiumEntry;
  /** The works and per-entry sources its citations may name, by handle. */
  sources: Record<string, SeedWork>;
  /** The entry file's path under the compendium root, which names the entry in the report. */
  where: string;
  /** `contentHash(entry)`, computed when the file was read. */
  hash: string;
  /** The hash the curator marked for update, when the file carries one. */
  seedUpdate?: string;
  /** Only beside `seedUpdate`: the update may overwrite a curator's or an editor's work. */
  overwriteEditor?: true;
}

export type IngredientRow = typeof ingredients.$inferSelect;

export type VariantRow = typeof ingredientVariants.$inferSelect;

export type FolkNameRow = typeof ingredientFolkNames.$inferSelect;

export type DeityRow = typeof ingredientDeities.$inferSelect;

export type CategoryRow = typeof ingredientCategories.$inferSelect;

export type SubstituteRow = typeof ingredientSubstitutes.$inferSelect;

export type LinkRow = typeof referenceLinks.$inferSelect;

/** A present row with every child row beneath it, live and soft-deleted alike: what the decision reads. */
export interface PresentState {
  row: IngredientRow;
  variants: VariantRow[];
  folkNames: FolkNameRow[];
  deities: DeityRow[];
  categories: CategoryRow[];
  substitutes: SubstituteRow[];
  links: LinkRow[];
}

/** What every decision in a run shares, read once after the run's inserts. */
export interface UpdateContext {
  picks: Picks;
  /** Every live compendium entry a substitute may link, the run's inserts included. */
  targets: Map<string, SubstituteTarget>;
  /** Each compendium-tier reference row's citation text by id, so a live link reads as the citation it came from. */
  referenceTexts: Map<string, string>;
  /** The variant ids a live stock row or spell layer holds. */
  inUse: Set<string>;
  /** The conversion manifest, identity to hash, or `null` when it is gone (load.ts). */
  manifest: Record<string, string> | null;
  /**
   * The run's `--force`: lifts refusals 1 to 4 for every marked
   * entry, as `overwriteEditor` lifts 1 to 3 for one file.
   */
  force: boolean;
}

export interface VariantPlan {
  /** A file form matched to its live row, picked or not: these rows stay. */
  matched: Map<SeedCompendiumVariant, VariantRow>;
  /** A matched, picked form whose columns differ. */
  update: { row: VariantRow; columns: ReturnType<typeof variantColumns> }[];
  /** A picked form with no live row. */
  insert: PickedVariant[];
  /** A live row no file form stands for. */
  remove: VariantRow[];
}

export interface Restate {
  row: LinkRow;
  cite: Citing;
  differs: ('nameBasis' | 'supports')[];
}

export interface ChildDiffs {
  folkNames: { insert: { ingredientId: string; name: string }[]; remove: string[] };
  deities: { rename: { id: string; name: string }[]; replace: boolean };
  categories: {
    insert: ReturnType<typeof categoryRows>;
    remove: { ingredientId: string; variantId: string | null; categoryId: string }[];
  };
  substitutes: { insert: ReturnType<typeof substituteRows>; remove: string[] };
  /**
   * A link whose owner, work and locator match keeps its row. `restate` is one whose name basis or supports differ: provenance, not content,
   * so it is left out of `differs` and written by `linkAttributes` whatever the entry's outcome.
   */
  references: { insert: Citing[]; remove: string[]; restate: Restate[] };
  differs: string[];
}

/** The whole difference between a file and its present row, and whether the update may land. */
export interface UpdatePlan {
  scalars: string[];
  variants: VariantPlan;
  /** The top-level fields that differ, scalars first, then the child lists, as the report prints them. */
  differs: string[];
  /** The update would change `name`, `canonicalName` or the slug: the keeper's to change. */
  identityChange: boolean;
  /** A removed form that stock or a spell layer holds. */
  formInUse: boolean;
}

/** What the run does with one present entry, the state table's rows. */
export type Outcome =
  | { kind: 'skip' }
  | { kind: 'edited'; differs: string[] }
  | { kind: 'retired' }
  | { kind: 'pending'; differs: string[] }
  | { kind: 'refused'; reason: string; differs: string[] }
  | { kind: 'update'; plan: UpdatePlan };

export interface Decision {
  /** The manifest hash the row adopts as its baseline first, with what differs from the file, when it has none and may. */
  adopt?: { hash: string; differs: string[] };
  outcome: Outcome;
}

/** What `linkAttributes` found: the links the seed writes, and the ones a person edited, kept. */
export interface LinkAttributes {
  write: Restate[];
  kept: { source: string; differs: string[] }[];
}
