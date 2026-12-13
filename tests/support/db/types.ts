import type postgres from 'postgres';
import type { createCompendiumEntry } from '@/modules/ingredients';
import type { Unit } from '@/modules/ingredients/schema/units';
import type { PgTable } from 'drizzle-orm/pg-core';

export interface IndexRow {
  unique: boolean;
  predicate: string | null;
  definition: string;
}

export interface CatalogueReads {
  columnNames(table: string): Promise<string[]>;
  indexRow(table: string, name: string): Promise<IndexRow | undefined>;
}

export interface ForeignKeyFacts {
  column: string;
  columns: string[];
  name: string;
  foreignColumnNames: string[];
  foreignTable: PgTable;
}

export interface Logged {
  query: string;
  params: unknown[];
}

export interface ReferenceSeed {
  workspace_id?: string | null;
  kind?: string;
  title?: string;
  authors?: string | null;
  container?: string | null;
  place?: string | null;
  published?: string | null;
  url?: string | null;
  modified?: string | null;
  accessed?: string | null;
}

export type ClientOptions = postgres.Options<Record<string, postgres.PostgresType>> | undefined;

// The one way a test seeds a cupboard entry it is not testing the writing of:
// raw, as `insertStock` is, so setup does not depend on the entry service
// (claude-docs/testing/fixture-factories.md, "Fixture factories").

export interface CupboardEntryFixture {
  workspaceId: string;
  ingredientId: string;
  label?: string | null;
  description?: string | null;
  safetyNotes?: string | null;
  elements?: string[] | null;
  celestialBodies?: string[] | null;
  zodiacSigns?: string[] | null;
  colors?: string[] | null;
  deleted?: boolean;
}

// How a test seeds a reference, and a link to one, that it is not testing the writing of. Raw, as
// `insertIngredient` is: setup must not depend on the code under test, and the tier rule the service
// holds is not held here, so a test can write the link the service would refuse.

export interface CitationFields {
  name_basis?: 'stated' | 'resolved' | 'unresolved' | 'unaudited' | null;
  supports?: string[] | null;
}

// The one way a test seeds a refused card open it is not testing the writing of: raw, as `insertStock` is,
// so setup does not depend on the attempts service (claude-docs/testing/fixture-factories.md, "Fixture factories").

export interface CardAttemptFixture {
  invitationId: string;
  userId: string;
  reason?: string;
  attempts?: number;
  deleted?: boolean;
}

export type CompendiumEntryInput = Parameters<typeof createCompendiumEntry>[1];

// The one way a test seeds a stock row it is not testing the writing of: raw,
// as `insertIngredient` is, so setup does not depend on the stock service
// (claude-docs/testing/fixture-factories.md, "Fixture factories").

export interface StockFixture {
  workspaceId: string;
  ingredientId: string;
  variantId: string;
  quantityOnHand?: string | null;
  unit?: Unit | null;
  lowStockThreshold?: string | null;
  deleted?: boolean;
}

export type AnySql = postgres.Sql | postgres.TransactionSql;

export type HelpArticleKind = 'faq' | 'article' | 'guide' | 'term';

export type HelpAudience = 'public' | 'staff' | 'keeper';

export interface HelpArticleSeed {
  id?: string;
  kind?: HelpArticleKind;
  audience?: HelpAudience;
  title?: string;
  slug?: string;
  summary?: string | null;
  search_terms?: string | null;
  body?: string;
  position?: number | null;
  seed_key?: string | null;
  parent_id?: string | null;
  shown?: boolean;
  deleted_at?: Date | null;
}

// The one raw way a test seeds a support request and its replies, without the send or reply services, so setup writes no
// audit and starts no mail (claude-docs/testing/fixture-factories.md, "Fixture factories").

export interface SupportRequestFixture {
  createdBy: string;
  senderEmail?: string | null;
  subject?: string;
  status?: 'open' | 'resolved' | 'closed';
}

export interface SupportReplyFixture {
  role: 'sender' | 'staff';
  createdBy: string;
  body: string;
  visibility?: 'public' | 'internal';
}

// The one raw way a test seeds a keeper's support time-out on a sender, without the time-out service, so setup writes no
// audit and starts no mail (claude-docs/testing/fixture-factories.md, "Fixture factories").

export interface SupportTimeoutFixture {
  /** A Postgres interval from now, such as `'2 days'`; negative for a time-out that has run out. */
  endsIn?: string | null;
  lifted?: boolean;
  address?: string;
}

// The one way a test seeds a coven it is not testing the writing of, through the raw client rather than
// `withAudit`: the row, its seats and, when asked, its current address (claude-docs/testing/fixture-factories.md,
// "Fixture factories").

export type Role = 'owner' | 'member' | 'viewer';

export type Sql = postgres.Sql | postgres.TransactionSql;

/** A `verifications` row as a reader of the table sees it. */
export interface VerificationRow {
  identifier: string;
  value: string;
  expires_at: Date;
}

export interface InsertWorkspaceOptions {
  // Only when a test needs a fixed address; otherwise it comes from the name.
  slug?: string;
  // Whose id stamps every row; A by default.
  author?: string;
  demo?: boolean;
  // Also write the coven's current address into `workspace_slugs`, as the seed and creation do.
  address?: boolean;
}

export interface DocumentSeed {
  key: string;
  title?: string;
  lede?: string;
  deleted_at?: Date | null;
}

export interface DocumentVersionSeed {
  number: number;
  /** Its document's title and lede when left out. */
  title?: string;
  lede?: string;
  body?: string;
  status?: 'draft' | 'published';
  /** As stored: a `timestamp` without a zone, read as UTC. */
  published_at?: string | null;
  deleted_at?: Date | null;
}

export interface DocumentMailingSeed {
  items: readonly { versionId: string; summary?: string }[];
  status?: 'sending' | 'sent' | 'replaced' | 'paused';
  recipient_count?: number;
  startedSecondsAgo?: number;
}

export type JournalEntry = {
  idx: number;
  version: string;
  when: number;
  tag: string;
  breakpoints: boolean;
};

export type MigrateRun = {
  code: number | null;
  killed: boolean;
  output: string;
  elapsedMs: number;
};

export type ProbeMigration = { tag: string; sql: string };

export type Journal = { entries: JournalEntry[] };
