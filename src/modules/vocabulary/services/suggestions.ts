import 'server-only';
import {
  type Claimant,
  type DeitySuggestion,
  type FormSuggestion,
  type VocabularySuggestion,
  findVocabularySuggestions,
} from '../../../db/repository';
import type { Session } from '../../../lib/session';
import { assertSearchText } from '../../../lib/validation';
import { readersOf } from '@/modules/coven';
import { celestialBodies, zodiacSigns } from '../schema/astrology';
import { deities } from '../schema/deities';
import { ingredientForms } from '../schema/ingredient-forms';
import type { PageEntry, PageRequest } from '../../../lib/types';

export type { Claimant, DeitySuggestion, FormSuggestion, VocabularySuggestion };

/** What a lookup asks of a named coven: only `ingredient: ['read']`, since the curated rows are global and every in-use value is one a reader could already list. */
const READ = { ingredient: ['read'] } as const;

/** Runs `find` over the coven readers `workspaceId` names (the compendium alone without one) with the query trimmed. */
async function suggest<T>(
  session: Session,
  workspaceId: string | null | undefined,
  query: string,
  find: (readers: Awaited<ReturnType<typeof readersOf>>, trimmed: string) => Promise<T>,
): Promise<T> {
  const readers = await readersOf(session, workspaceId, READ);
  assertSearchText(query);
  return find(readers, query.trim());
}

/**
 * What a `celestialBodies` entry offers as `query` is typed: the curated bodies first,
 * a name match before a description match, then values already written in the
 * compendium or this workspace that no body curates. A blank query offers all.
 * Without a workspace, the values written in the compendium alone.
 *
 * @throws {Forbidden} a workspace is named and the caller may not read its
 * ingredients.
 */
export function suggestCelestialBodies(
  session: Session,
  workspaceId: string | null | undefined,
  query: string,
  page: PageRequest,
): Promise<PageEntry<VocabularySuggestion>[]> {
  return suggest(session, workspaceId, query, (readers, trimmed) =>
    findVocabularySuggestions(readers, celestialBodies, trimmed, page),
  );
}

/**
 * The same for a `zodiacSigns` entry, over the signs.
 *
 * @throws {Forbidden} a workspace is named and the caller may not read its
 * ingredients.
 */
export function suggestZodiacSigns(
  session: Session,
  workspaceId: string | null | undefined,
  query: string,
  page: PageRequest,
): Promise<PageEntry<VocabularySuggestion>[]> {
  return suggest(session, workspaceId, query, (readers, trimmed) =>
    findVocabularySuggestions(readers, zodiacSigns, trimmed, page),
  );
}

/**
 * What the `form` field offers as `query` is typed: the curated forms first,
 * each with its group, a name match before a description match, then values
 * already written in the compendium or this workspace that no live form
 * curates. Each names the in-scope ingredients already claiming it. Without a
 * workspace, the compendium alone is in scope.
 *
 * @throws {Forbidden} a workspace is named and the caller may not read its
 * ingredients.
 */
export function suggestForms(
  session: Session,
  workspaceId: string | null | undefined,
  query: string,
  page: PageRequest,
): Promise<PageEntry<FormSuggestion>[]> {
  return suggest(session, workspaceId, query, (readers, trimmed) =>
    findVocabularySuggestions(readers, ingredientForms, trimmed, page),
  );
}

/**
 * What a `deities` entry offers as `query` is typed: the curated deities
 * first, each with its tradition, a name match before a description match,
 * then values already written in the compendium or this workspace that no
 * live deity curates. Without a workspace, the compendium alone is in scope.
 *
 * @throws {Forbidden} a workspace is named and the caller may not read its
 * ingredients.
 */
export function suggestDeities(
  session: Session,
  workspaceId: string | null | undefined,
  query: string,
  page: PageRequest,
): Promise<PageEntry<DeitySuggestion>[]> {
  return suggest(session, workspaceId, query, (readers, trimmed) =>
    findVocabularySuggestions(readers, deities, trimmed, page),
  );
}
