import type { Answer } from '../../../support/graphql/types';

interface FolkNameNode {
  id: string;
  name: string;
}

export interface CommonNameConnection {
  edges: { cursor: string; node: Record<string, unknown> }[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}

interface CompendiumNode {
  id: string;
  name: string;
  canonicalName: string | null;
  nomenclature: string;
  isGlobal: boolean;
  folkNames: FolkNameNode[];
  categories: { name: string; group: { name: string; colorDark: string } }[];
}

export interface CompendiumConnection {
  edges: { cursor: string; score: number | null; node: CompendiumNode }[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}

export interface DuplicateNode {
  id: string;
  name: string;
  canonicalName: string | null;
  isGlobal: boolean;
  folkNames: FolkNameNode[];
}

export interface DuplicateConnection {
  edges: { cursor: string; score: number; node: DuplicateNode }[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}

export type Result = Answer<{ possibleDuplicates: DuplicateConnection }>;

export interface IngredientNode {
  id: string;
  name: string;
  nomenclature: string;
  canonicalName: string | null;
  isGlobal: boolean;
  folkNames: FolkNameNode[];
  categories: { name: string }[];
}

export interface IngredientVariantNode {
  id: string;
  form: string;
  formChoice: { id: string } | null;
  description: string | null;
  safetyNotes: string | null;
  elements: string[] | null;
  celestialBodies: string[] | null;
  zodiacSigns: string[] | null;
  colors: string[] | null;
  categories: { name: string }[];
  substitutes: (SubstituteNode & { variant: { id: string; form: string } | null })[];
  references: { reference: { title: string }; locator: string | null }[];
  audit: { createdBy: string; updatedBy: string };
}

interface IngredientDeityNode {
  name: string;
  deity: { id: string; tradition?: { name: string } } | null;
}

export interface SubstituteNode {
  name: string;
  ingredient: { id: string; name?: string } | null;
}

export interface WorkspaceIngredientNode {
  id: string;
  name: string;
  nomenclature: string;
  elements: string[] | null;
  deities: IngredientDeityNode[];
  folkNames: FolkNameNode[];
  substitutes: SubstituteNode[];
  isGlobal: boolean;
  audit: { createdBy: string; updatedBy: string };
  [field: string]: unknown;
}

export interface IngredientSuggestionConnection {
  edges: { cursor: string; group: 'yours' | 'compendium'; node: DuplicateNode }[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}

export interface ReferenceNode {
  id: string;
  kind: string;
  authors: string | null;
  title: string;
  container: string | null;
  url: string | null;
  modified: string | null;
  accessed: string | null;
  citation: string;
  isGlobal: boolean;
  audit: { createdBy: string; updatedBy: string };
}

export interface InventoryItemNode {
  id: string;
  quantityOnHand: number | null;
  unit: string | null;
  unitDimension: string | null;
  lowStockThreshold: number | null;
  source: string | null;
  acquiredDate: string | null;
  ingredient: { id: string; name: string; stock: { id: string; quantityOnHand: number | null }[] };
  variant: { id: string; form: string };
  audit: { createdBy: string; updatedBy: string };
}

export interface CupboardEntryNode {
  id: string;
  label: string | null;
  description: string | null;
  safetyNotes: string | null;
  elements: string[] | null;
  celestialBodies: string[] | null;
  zodiacSigns: string[] | null;
  colors: string[] | null;
  annotated: boolean;
  compendiumName: string;
}

export interface Converted {
  convertCompendiumEntryToLocal: {
    entry: { id: string; slug: string; name: string };
    dropped: Record<string, string[]>;
  };
}

export interface ListNode {
  id: string;
  name: string;
  isGlobal: boolean;
  categories: { name: string }[];
  stock: { id: string; variant: { form: string } }[];
}

export interface ListConnection {
  edges: { cursor: string; node: ListNode }[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}

// The two queries, `compendiumFacets` and `workspaceIngredientFacets`.
// How each value is counted, and who may read which coven's counts, is services/ingredient-facets.test.ts's and tests/db/repository/ingredient-facets.test.ts's.
// Here: the arguments reaching the service, each value typed as its argument, and the one refusal on the wire. Signed-out answers are tests/db/graphql-query-scopes.test.ts's.

export interface FacetCount {
  value: string;
  count: number;
}

export type Facets = Record<
  'forms' | 'deities' | 'categories' | 'zodiacSigns' | 'celestialBodies' | 'elements' | 'toxic',
  FacetCount[]
>;

export interface Matches {
  compendiumMatches: { edges: { node: { id: string; name: string; inCupboard: boolean } }[] };
}

export interface FlaggedNode {
  id: string;
  toxic: boolean;
  variants: { form: string; toxic: boolean }[];
}
