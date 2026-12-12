import type { ingredients } from '../../../modules/ingredients/schema/ingredients';
import type { SeedCompendiumVariant } from '../types';
import type { ingredientVariants } from '../../../modules/ingredients/schema/ingredient-variants';
import type { ingredientFolkNames } from '../../../modules/ingredients/schema/ingredient-folk-names';
import type { ingredientDeities } from '../../../modules/ingredients/schema/ingredient-deities';
import type { ingredientCategories } from '../../../modules/ingredients/schema/ingredient-categories';
import type { ingredientSubstitutes } from '../../../modules/ingredients/schema/ingredient-substitutes';

import type { CompendiumFileSections } from '../types';

import type { SeedWork } from '../types';

import type { SeedCompendiumShard, SeedCompendiumEntry } from '../types';

import type { NameBasis } from '../../../modules/ingredients/schema/ingredient-enums';

import type { SeedCompendiumFile, SeedCitation } from '../types';

import type { AuditReport } from '../types';

import type { CitationFields } from '../../../lib/types';

export type ApplyResult = { text: string; added: number } | { issue: string };

/** What Wikipedia says of a title: the page it lands on, or that it has none. */
export type PageInfo = { title: string; disambiguation?: boolean } | { missing: true };

/** Lookups by `wikiKey(requested title)`. */
export type PageLookup = ReadonlyMap<string, PageInfo>;

export type UnresolvedReason =
  | 'no-wikipedia-source'
  | 'no-heading'
  | 'collision'
  | 'not-looked-up'
  | 'no-page'
  | 'disambiguation'
  | 'other-page';

export interface Resolution {
  path: string;
  source: string;
  /** The citation's locator, which with the source finds it in the file. */
  locator?: string;
  headedAs: string;
  /** The entry's `stated` Wikipedia source whose article the heading lands on. */
  resolvedBy: string;
  citedOn: string[];
  /** The article both land on. */
  article: string;
}

export interface Unresolved {
  path: string;
  source: string;
  headedAs?: string;
  reason: UnresolvedReason;
}

export interface ResolveReport {
  resolutions: Resolution[];
  unresolved: Unresolved[];
}

export type WikiPages = ReadonlyMap<string, string>;

export type Sources = Readonly<Record<string, CitationFields>>;

export type ResolveApplyResult = { text: string; written: number } | { issue: string };

export interface AuditRunOptions {
  root: string;
  wiki: ReadonlyMap<string, string>;
  mode: 'report' | 'apply';
  /** On `apply`, write the candidates that name no other formal name too. */
  includeUnnamed?: boolean;
}

export interface AuditRunResult {
  report: AuditReport;
  changed: string[];
  /** Why a file could not be read or written; the loader's issues stop the run. */
  issues: string[];
}

export interface ResolveRunOptions {
  root: string;
  lookup: PageLookup;
  /** The fetched Wikipedia pages, read for a taxobox naming an entry's own article. */
  wiki?: ReadonlyMap<string, string>;
  dryRun?: boolean;
}

export interface ResolveRunResult extends ResolveReport {
  changed: string[];
  issues: string[];
}

export interface Template {
  name: string;
  /** The text between the name and the closing braces, nested templates included. */
  body: string;
}

/** One citation as the audit reads it: where on the file, and under which heading. */
export interface Reading {
  file: SeedCompendiumFile;
  citation: SeedCitation<string>;
  citedOn: string;
  headedAs?: string;
  /** The heading is the work's title, the locator naming none. */
  workTitle: boolean;
}

/** Where a name was found in the corpus, for a collision's evidence. */
export interface NameUse {
  canonicalName: string;
  path: string;
  field: string;
}

/** A value the canonical projection may hold: JSON with no null, no empty string, no empty list. */
export type CanonicalValue =
  string | true | readonly CanonicalValue[] | { readonly [key: string]: CanonicalValue };

export type InFile<Field> = Field extends 'colors' ? 'colours' : Field;

/** A citation as either schema validates it, before its `supports` names are mapped. */
export interface FileCitation {
  source: string;
  locator?: string;
  supports: readonly string[];
  nameBasis?: NameBasis;
  headedAs?: string;
  resolvedBy?: string;
}

/**
 * The curated vocabularies an entry may name, each by the slug of a name its
 * seed literal holds. A deity may be named by one of its other names too,
 * so `deities` answers the curated deities a name can mean.
 */
export interface CuratedNames {
  forms: ReadonlySet<string>;
  categories: ReadonlySet<string>;
  deities: (name: string) => readonly string[];
  celestialBodies: ReadonlySet<string>;
  zodiacSigns: ReadonlySet<string>;
}

/**
 * Every issue in `shards`, in shard and entry order; empty when the list is
 * fit to seed. `works` and `curated` are the shared works and the curated
 * vocabularies, given so a test can hold them still.
 */
export interface GuardOptions {
  works?: Record<string, CitationFields>;
  curated?: CuratedNames;
  /**
   * How an issue names an entry: `<shard>: <label>` by default, the file's
   * path for a file, since two files may share a label (the two Aspens).
   */
  whereOf?: (shard: SeedCompendiumShard, entry: SeedCompendiumEntry) => string;
  /**
   * Which entries the content rules are reported for: every one by default; the files' guard passes the `approved` ones, as a
   * `needs-review` file may be unfinished but its identity, slug and path rules still run on every entry.
   */
  reportContent?: (entry: SeedCompendiumEntry) => boolean;
}

export interface FilesGuardOptions extends Pick<GuardOptions, 'works' | 'curated'> {
  /** The branch the run is for; `releaseBranch()` by default. `null` is no release branch. */
  branch?: string | null;
}

export interface LoadedCompendium {
  root: string;
  files: SeedCompendiumFile[];
  /** The per-entry sources, by handle, from `sources/<handle>.yaml`. The shared works are `WORKS`. */
  sources: Record<string, SeedWork>;
  /** One synthetic shard named `compendium`, so `checkCompendium` and the seed take the files as they took the literals. */
  shards: SeedCompendiumShard[];
  unaudited: string[];
  /** What could not be read: a file's parse issues, a stray file, a folder for no naming system. */
  issues: string[];
}

export type MarkResult = { text: string; hash: string } | { issue: string };

export interface ParsedEntryFile {
  /** The file, when it parsed clean; absent when `issues` holds anything. */
  file?: SeedCompendiumFile;
  issues: string[];
}

export interface Body {
  name: string;
  description: string | undefined;
  sections: CompendiumFileSections;
}

/** One entry the run met, by its file's path, with the fields the file and the row disagree on. */
export interface EntryOutcome {
  /** The entry file's path under the compendium root. */
  where: string;
  /** The top-level fields that differ between the file and the row, `description` or `categories`; empty when none. */
  differs: string[];
}

/** An entry the run refused to update, with the reason in the words the run prints. */
export interface RefusedEntry extends EntryOutcome {
  reason: string;
}

/** A citation or source a person edited whose provenance the file restates differently: kept as the person left it, reported, never refused. */
export interface KeptCitation {
  /** The entry file citing it; `null` for a source's own mark, which no one entry owns. */
  where: string | null;
  /** The work's handle in the works list; a vocabulary source's citation. */
  source: string;
  /** `nameBasis`, `supports` or `scholarly`: what the file says differently. */
  differs: string[];
}

export interface SeedCompendiumReport {
  /** Entries absent before the run and inserted whole. */
  inserted: number;
  /** Of those inserted, how many landed hidden for want of a category. */
  hidden: number;
  /** Entries whose stored hash equals the file's and whose row matches it: nothing to do. */
  skipped: number;
  /** Entries whose stored hash equals the file's but whose row differs because a person worked on it on the site, with what differs: left alone. */
  edited: EntryOutcome[];
  /** Entries whose marked update was applied. */
  updated: string[];
  /** Entries whose file and row disagree but whose file is not marked for update, or whose mark is stale, with what differs. */
  pending: EntryOutcome[];
  /** Entries a curator soft-deleted, which the seed never revives. */
  retired: string[];
  /** Rows with no stored hash that took the conversion manifest's hash as their baseline. */
  adopted: EntryOutcome[];
  refused: RefusedEntry[];
  kept: KeptCitation[];
}

/** A curated row a literal names, by the key its seed gave it: its id and current spelling, or `null` once retired. */
export type CuratedPick = { id: string; name: string } | null;

/** The five curated vocabularies an entry picks from, each by seed key. */
export interface Picks {
  forms: Map<string, CuratedPick>;
  categories: Map<string, CuratedPick>;
  deities: Map<string, CuratedPick>;
  celestialBodies: Map<string, CuratedPick>;
  zodiacSigns: Map<string, CuratedPick>;
}

/** An `ingredients` row's content columns: what an update may change, before the tier, key and stamps. */
export type EntryColumns = Pick<
  typeof ingredients.$inferInsert,
  | 'name'
  | 'canonicalName'
  | 'nomenclature'
  | 'slug'
  | 'description'
  | 'elements'
  | 'celestialBodies'
  | 'zodiacSigns'
  | 'colors'
  | 'safetyNotes'
  | 'toxic'
>;

/** A form the entry names whose curated pick is live, with that pick. */
export interface PickedVariant {
  variant: SeedCompendiumVariant;
  form: NonNullable<CuratedPick>;
}

/** An `ingredient_variants` row's content columns, under the pick's current spelling. */
export type VariantColumns = Pick<
  typeof ingredientVariants.$inferInsert,
  | 'form'
  | 'formId'
  | 'description'
  | 'safetyNotes'
  | 'toxic'
  | 'elements'
  | 'celestialBodies'
  | 'zodiacSigns'
  | 'colors'
>;

export type FolkNameRow = Pick<typeof ingredientFolkNames.$inferInsert, 'ingredientId' | 'name'>;

export type DeityRow = Pick<
  typeof ingredientDeities.$inferInsert,
  'ingredientId' | 'deityId' | 'name' | 'position'
>;

export type CategoryRow = Pick<
  typeof ingredientCategories.$inferInsert,
  'ingredientId' | 'variantId' | 'categoryId'
>;

/** A substitute's possible targets: each live compendium entry by seed key and by identity, with its live forms. */
export interface SubstituteTarget {
  id: string;
  variants: Map<string, string>;
}

/** An `ingredient_substitutes` row before its stamps. */
export type SubstituteRow = Pick<
  typeof ingredientSubstitutes.$inferInsert,
  'ingredientId' | 'variantId' | 'substituteId' | 'substituteVariantId' | 'name'
>;

/** The row a citation links: the entry, or one of its forms. */
export type LinkOwner = { ingredientId: string } | { ingredientVariantId: string };

/** A citation with the work it names, resolved, and the row it links. */
export interface Citing {
  citation: SeedCitation<string>;
  fields: SeedWork;
  text: string;
  owner: LinkOwner;
}

/** The shape of the API's reply that is read here. */
export interface ApiReply {
  query?: {
    normalized?: { from: string; to: string }[];
    redirects?: { from: string; to: string }[];
    pages?: {
      title: string;
      missing?: boolean;
      invalid?: boolean;
      pageprops?: { disambiguation?: unknown };
    }[];
  };
}

export type Fetcher = (url: string) => Promise<ApiReply>;

/** An entry file that names no category on the entry or on any form, with its status. */
export type UncategorisedFile = Pick<SeedCompendiumFile, 'path' | 'status'>;
