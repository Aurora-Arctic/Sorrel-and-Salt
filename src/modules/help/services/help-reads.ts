import 'server-only';
import {
  findAllHelpArticleChildren,
  findHelpArticleBySlug,
  findHelpArticleChildren,
  findHelpArticlePathPage,
  findHelpArticleIndexPage,
  findHelpArticleKeeperPage,
  findHelpArticleSearchCount,
  findHelpArticleSearchPage,
  findHelpArticleStaffPage,
  findHelpFaqPage,
  findHelpGlossaryPage,
  findOneById,
} from '@/db/repository';
import type { HelpArticleRow } from '@/db/repository';
import { cachedHelpRead } from '@/lib/help-cache';
import { NotFound } from '@/lib/errors';
import type { Session } from '@/lib/session';
import type { Cursor, PageCount, PageEntry, PageRequest } from '@/lib/types';
import { trimmedOrUndefined } from '@/lib/text';
import { assertSearchText, isRowId } from '@/lib/validation';
import { assertSiteAdmin, assertStaffHelpReader } from '@/modules/identity';
import { helpArticles } from '../schema/help-articles';
import type {
  HelpArticle,
  HelpArticleLink,
  HelpArticleWithChildren,
  HelpKeeperFilter,
  HelpReach,
} from '../types';
import { reachOf } from './reach';
import { HELP_LIST_LIMIT, NO_HELP_ARTICLE, toHelpArticles } from './rows';

// The public reads take no session: a signed-out reader sees what any reader sees, and a staff or keeper row, a hidden or a deleted one is never answered.
// Every read but the keeper's two answers shown rows alone, a keeper's included: a keeper sees a hidden row only in the list and the editor.
// The staff reads and the search are never cached, since what they answer depends on who asks.

/** One live row by id; a malformed id is the same NotFound as a missing one, so Postgres never sees it. */
export async function requireHelpArticle(id: string): Promise<HelpArticleRow> {
  const row = isRowId(id) ? await findOneById(helpArticles, id) : undefined;
  if (!row) throw new NotFound(NO_HELP_ARTICLE);
  return row;
}

async function mapPage(
  entries: PageEntry<HelpArticleRow>[],
  reach: HelpReach,
): Promise<PageEntry<HelpArticle>[]> {
  const nodes = await toHelpArticles(
    entries.map((entry) => entry.node),
    reach,
  );
  return entries.map(({ cursor }, index) => ({ node: nodes[index], cursor }));
}

async function withAnsweredChildren(
  row: HelpArticleRow,
  children: readonly HelpArticleRow[],
  reach: HelpReach,
): Promise<HelpArticleWithChildren> {
  const [article, ...answered] = await toHelpArticles([row, ...children], reach);
  return { ...article, children: answered };
}

async function withChildren(
  row: HelpArticleRow,
  reach: HelpReach,
): Promise<HelpArticleWithChildren> {
  const children =
    row.kind === 'guide' || row.kind === 'article'
      ? await findHelpArticleChildren(reach, [row.id])
      : [];
  return withAnsweredChildren(row, children, reach);
}

async function publicFaq(page: PageRequest) {
  return mapPage(await findHelpFaqPage(page), 'public');
}

async function publicIndex(page: PageRequest) {
  return mapPage(await findHelpArticleIndexPage(page), 'public');
}

async function publicGlossary(page: PageRequest) {
  return mapPage(await findHelpGlossaryPage(page), 'public');
}

async function publicLinks(): Promise<HelpArticleLink[]> {
  const entries = await findHelpArticlePathPage({ limit: HELP_LIST_LIMIT, inverted: false });
  const rows = entries.map((entry) => entry.node);
  const topLevel = new Map(rows.filter((row) => !row.parentId).map((row) => [row.id, row.slug]));
  return rows.flatMap(({ parentId, slug, title, summary }) => {
    const link = (path: string) => [{ path, title, summary }];
    if (!parentId) return link(`/help/${slug}`);
    const parent = topLevel.get(parentId);
    return parent ? link(`/help/${parent}/${slug}`) : [];
  });
}

async function publicPaths(): Promise<string[]> {
  return (await publicLinks()).map((link) => link.path);
}

async function publicArticle(slug: string): Promise<HelpArticleWithChildren> {
  const row = await findHelpArticleBySlug(slug, 'public');
  if (!row) throw new NotFound(NO_HELP_ARTICLE);
  return withChildren(row, 'public');
}

const cachedPaths = cachedHelpRead('help-paths', publicPaths);

/** The address of each public article and public sub page, which the sitemap lists. Takes no session: one cached read for every viewer. */
export function listHelpArticlePaths(): Promise<string[]> {
  return cachedPaths();
}

/** Each public article and public sub page with its title and summary, which llms.txt lists. Takes no session. */
export const listHelpArticleLinks = cachedHelpRead('help-links', publicLinks);

/** The public FAQ entries, in position order. */
export const readHelpFaq = cachedHelpRead('help-faq', publicFaq);

/** The public top-level articles, in position order. */
export const readHelpArticleIndex = cachedHelpRead('help-index', publicIndex);

/** The public glossary terms, A to Z. */
export const readHelpGlossary = cachedHelpRead('help-glossary', publicGlossary);

/** @throws {NotFound} no live public row holds the slug. */
export const readHelpArticle = cachedHelpRead('help-article', publicArticle);

/**
 * A row of any audience the session reaches, with the children it reaches.
 *
 * @throws {Forbidden} the session is neither a curator nor a keeper.
 * @throws {NotFound} no live row holds the slug within the session's reach.
 */
export async function readStaffHelpArticle(
  session: Session,
  slug: string,
): Promise<HelpArticleWithChildren> {
  assertStaffHelpReader(session);
  const reach = reachOf(session);
  const row = await findHelpArticleBySlug(slug, reach);
  if (!row) throw new NotFound(NO_HELP_ARTICLE);
  return withChildren(row, reach);
}

/**
 * Every live row of every kind the session reaches, A to Z.
 *
 * @throws {Forbidden} the session is neither a curator nor a keeper.
 */
export async function listStaffHelpArticles(
  session: Session,
  page: PageRequest,
  { withPublic = true }: { withPublic?: boolean } = {},
): Promise<PageEntry<HelpArticle>[]> {
  assertStaffHelpReader(session);
  const reach = reachOf(session);
  return mapPage(await findHelpArticleStaffPage(reach, page, { withPublic }), reach);
}

/** The rows the reader reaches that `query` finds, best first; a blank query finds none. A null session is a signed-out reader. */
export async function searchHelp(
  session: Session | null,
  query: string,
  page: PageRequest,
): Promise<PageEntry<HelpArticle, { score: number }>[]> {
  assertSearchText(query);
  const text = trimmedOrUndefined(query);
  if (text === undefined) return [];
  const reach = reachOf(session);
  const entries = await findHelpArticleSearchPage(reach, text, page);
  const nodes = await toHelpArticles(
    entries.map((entry) => entry.node),
    reach,
  );
  return entries.map(({ cursor, score }, index) => ({ node: nodes[index], cursor, score }));
}

/**
 * How many rows `searchHelp` finds for the same reader, and how many come before `start` in its pages' order, null with no `start`.
 * A blank query finds none. Never cached, as the search is not.
 */
export async function countHelpSearch(
  session: Session | null,
  query: string,
  start: Cursor | undefined,
): Promise<PageCount> {
  assertSearchText(query);
  const text = trimmedOrUndefined(query);
  if (text === undefined) return { totalCount: 0, countBefore: null };
  return findHelpArticleSearchCount(reachOf(session), text, start);
}

/**
 * Every live row the filter admits, of every kind and audience, shown and hidden, A to Z: the keeper's list.
 *
 * @throws {Forbidden} the session is not a site keeper.
 */
export async function listKeeperHelpArticles(
  session: Session,
  filter: HelpKeeperFilter,
  page: PageRequest,
): Promise<PageEntry<HelpArticle>[]> {
  assertSiteAdmin(session);
  assertSearchText(filter.query);
  return mapPage(await findHelpArticleKeeperPage(filter, page), 'keeper');
}

/**
 * One live row, shown or hidden, with every live child in position order: what the editor opens.
 *
 * @throws {Forbidden} the session is not a site keeper.
 * @throws {NotFound} no live row holds the id.
 */
export async function readKeeperHelpArticle(
  session: Session,
  id: string,
): Promise<HelpArticleWithChildren> {
  assertSiteAdmin(session);
  const row = await requireHelpArticle(id);
  const children = await findAllHelpArticleChildren(row.id);
  return withAnsweredChildren(row, children, 'keeper');
}
