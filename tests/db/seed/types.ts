import type { SeedHelpArticle } from '@/db/seed/types';
import type { SeedDatabase, SeedRunOptions } from '@/db/seed/types';

export interface SeedEntry {
  name: string;
  prepare?: (handle: SeedDatabase) => Promise<void>;
  seed: (handle: SeedDatabase, options?: SeedRunOptions) => Promise<unknown>;
  fillSeed?: (handle: SeedDatabase) => Promise<void>;
  run: (handle: SeedDatabase) => Promise<void>;
  tables: string[];
}

export interface VocabularyRow {
  id: string;
  name: string;
  slug: string;
  seed_key: string | null;
  description: string;
  created_by: string;
  updated_by: string;
  deleted_at: Date | null;
}

export interface CategoryGroupRow {
  id: string;
  name: string;
  slug: string;
  color_dark: string;
  color_light: string;
  description: string;
  created_by: string;
  updated_by: string;
  deleted_at: Date | null;
}

export interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string;
  group_id: string;
  created_by: string;
  updated_by: string;
  deleted_at: Date | null;
}

export interface FormRow {
  id: string;
  name: string;
  slug: string;
  seed_key: string | null;
  description: string;
  group_id: string;
  created_by: string;
  updated_by: string;
  deleted_at: Date | null;
}

export interface UserRow {
  id: string;
  email: string;
  role: 'user' | 'admin';
  can_create_workspace: boolean;
  created_by: string;
  updated_by: string;
  deleted_at: Date | null;
}

export interface DeityTraditionRow {
  id: string;
  name: string;
  slug: string;
  seed_key: string | null;
  description: string;
  created_by: string;
  updated_by: string;
  deleted_at: Date | null;
}

export interface DeityRow {
  id: string;
  name: string;
  slug: string;
  seed_key: string | null;
  description: string;
  tradition_id: string;
  created_by: string;
  updated_by: string;
  deleted_at: Date | null;
}

export type DocLinkKind = 'tradition' | 'deity' | 'celestialBody' | 'zodiacSign';

export interface DocLink {
  kind: DocLinkKind;
  name: string;
  locator: string | null;
}

export interface ReferenceRow {
  id: string;
  workspace_id: string | null;
  kind: 'book' | 'chapter' | 'article' | 'entry' | 'web_page';
  title: string;
  authors: string | null;
  container: string | null;
  contributors: string | null;
  edition: string | null;
  volume: string | null;
  issue: string | null;
  series: string | null;
  place: string | null;
  publisher: string | null;
  published: string | null;
  pages: string | null;
  host: string | null;
  url: string | null;
  modified: string | null;
  accessed: string | null;
  note: string | null;
  scholarly: boolean;
  seed_key: string | null;
  created_by: string;
  updated_by: string;
  updated_at: Date;
  deleted_at: Date | null;
}

export interface ReferenceLinkRow {
  id: string;
  reference_id: string;
  deity_id: string | null;
  deity_tradition_id: string | null;
  celestial_body_id: string | null;
  zodiac_sign_id: string | null;
  locator: string | null;
  created_by: string;
  updated_by: string;
  deleted_at: Date | null;
}

export interface LinkRow {
  id: string;
  seed_key: string;
  locator: string | null;
  form: string | null;
  name_basis: string | null;
  supports: string[] | null;
}

export interface EntryRow {
  seed_content_hash: string | null;
  updated_by: string;
  updated_at: Date;
  curator_reviewed_at: Date | null;
}

export interface HelpRow {
  id: string;
  seed_key: string | null;
  kind: string;
  audience: string;
  title: string;
  slug: string;
  summary: string | null;
  body: string;
  position: number | null;
  parent_key: string | null;
  parent_id: string | null;
  shown: boolean;
  created_by: string;
  updated_by: string;
  updated_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
}

export interface SeededRow {
  key: string;
  title: string;
  lede: string;
  seed_key: string | null;
  number: number;
  body: string;
  status: string;
  published_at: string | null;
}

// Which rows the shipped help list holds, read without a database: each FAQ, article, sub page and glossary term the help
// record names (claude-docs/tasks/v1/m17.md, M17.17), with its audience and its parent. What the prose says is reviewed, not tested;
// a body is only required to be there. Running the seed is help.test.ts's.

export type Audience = SeedHelpArticle['audience'];

export interface Expected {
  title: string;
  audience: Audience;
  parent: string | null;
}
