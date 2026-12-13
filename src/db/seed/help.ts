import { and, eq, exists, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { BOOTSTRAP_USER_ID } from '../bootstrap';
import { helpArticles } from '../../modules/help/schema/help-articles';
import { applyAudit } from '../audit';
import { BOOTSTRAP_SESSION, touched } from './bootstrap-admin';
import { FAQ_ENTRIES } from './help-content/faq';
import { GLOSSARY_ENTRIES } from './help-content/glossary';
import { PUBLIC_ARTICLES } from './help-content/articles';
import { SEARCH_TERMS } from './help-content/search-terms';
import { STAFF_ARTICLES } from './help-content/staff';
import { beginSeedTransaction, insertStamped } from './idempotent';
import { slugify } from '../../lib/slugify';
import type { SeedDatabase, SeedHelpArticle, SeedTransaction } from './types';
import type { SeedHelpOptions, HelpRow } from './types';

// The help centre's entries: the FAQ, the articles with their sub pages, and the glossary, seeded from the modules under
// `help-content/`. Rows are found by `seed_key`, deleted ones included. A row nobody but the seed has written is restated to the
// list's current text; one a person edited is left as they wrote it, and one a person deleted is never written again. A row
// whose entry left the list is retired, before any insert so a new entry may take its slug, unless a person edited it or a
// live sub page staying behind hangs beneath it; one the seed retired is revived when its entry returns
// (claude-docs/design-decisions/support.md, "The help seed"). A row a person stamped is handed back to the seed by a migration
// that restamps it as the bootstrap user, with `app.touch_row` on for the statement: `set_updated_at()` reverts a write that
// changes only the stamps, which a row whose `created_by` is already the bootstrap user would otherwise be.

/** Every entry of the shipped list: parents before their sub pages. */
export function loadHelpArticles(): SeedHelpArticle[] {
  const entries = [...FAQ_ENTRIES, ...PUBLIC_ARTICLES, ...STAFF_ARTICLES, ...GLOSSARY_ENTRIES];
  const keys = new Set(entries.map((entry) => entry.seedKey));
  const unknown = Object.keys(SEARCH_TERMS).filter((key) => !keys.has(key));
  if (unknown.length > 0)
    throw new Error(`Search terms for entries not in the list: ${unknown.join(', ')}`);
  return entries.map((entry) => ({ ...entry, searchTerms: SEARCH_TERMS[entry.seedKey] ?? null }));
}

/** Seeds the help entries in a transaction of its own; returns a `RETIRED` or `KEPT` line per entry the list dropped. */
export async function seedHelp(
  db: SeedDatabase,
  { articles: wanted, ...options }: SeedHelpOptions = {},
): Promise<string[]> {
  const entries = wanted ?? loadHelpArticles();
  return beginSeedTransaction(db, (tx) => seedHelpEntries(tx, entries), options);
}

/** The same seed inside a transaction the caller opened. Assumes the GUC is published and the bootstrap user exists. */
export async function seedHelpEntries(
  tx: SeedTransaction,
  entries: SeedHelpArticle[],
): Promise<string[]> {
  const present = await tx.select().from(helpArticles);
  const lines = await retireDropped(tx, present, new Set(entries.map((entry) => entry.seedKey)));
  const rowByKey = new Map(
    present.flatMap((row) => (row.seedKey === null ? [] : [[row.seedKey, row]])),
  );
  const idByKey = new Map(
    present.flatMap((row) => (row.seedKey === null ? [] : [[row.seedKey, row.id]])),
  );
  // A parent comes before its sub pages, whatever order the list was written in.
  const ordered = [...entries].sort(
    (a, b) => Number(a.parent !== null) - Number(b.parent !== null),
  );

  for (const entry of ordered) {
    const existing = rowByKey.get(entry.seedKey);
    if (existing?.deletedAt && existing.deletedBy !== BOOTSTRAP_USER_ID) continue;
    const parentId = entry.parent === null ? null : (idByKey.get(entry.parent) ?? null);
    if (entry.parent !== null && parentId === null) {
      throw new Error(
        `${entry.seedKey}: its parent ${entry.parent} is not in the list or the table`,
      );
    }
    const parentEntry = entries.find((other) => other.seedKey === entry.parent);
    if (parentEntry !== undefined && parentEntry.kind !== 'guide') {
      throw new Error(`${entry.seedKey}: its parent ${entry.parent} is not a guide`);
    }
    const values = {
      kind: entry.kind,
      audience: entry.audience,
      title: entry.title,
      slug: slugify(entry.title),
      summary: entry.summary,
      searchTerms: entry.searchTerms ?? null,
      body: entry.body,
      position: entry.position,
      parentId,
    };
    if (existing === undefined) {
      const [row] = await insertStamped(tx, helpArticles, [{ ...values, seedKey: entry.seedKey }]);
      idByKey.set(entry.seedKey, row.id);
      continue;
    }
    if (touched(existing)) continue;
    await tx
      .update(helpArticles)
      // The deletion stamps sit outside applyAudit, which drops every audit field from its payload.
      .set({ ...applyAudit('update', values, BOOTSTRAP_SESSION), deletedAt: null, deletedBy: null })
      .where(eq(helpArticles.id, existing.id));
  }
  await makeGuides(tx);
  return lines;
}

/**
 * Makes each live top-level article holding a live sub page a guide, whoever wrote it, setting the kind alone so a keeper's
 * edit stays the keeper's. Here and not in a migration: the migrator runs every pending file in one transaction, and Postgres
 * refuses a new enum value inside the transaction that adds it.
 */
async function makeGuides(tx: SeedTransaction): Promise<void> {
  const child = alias(helpArticles, 'child');
  await tx
    .update(helpArticles)
    .set({ kind: 'guide' })
    .where(
      and(
        eq(helpArticles.kind, 'article'),
        isNull(helpArticles.parentId),
        isNull(helpArticles.deletedAt),
        exists(
          tx
            .select({ id: child.id })
            .from(child)
            .where(and(eq(child.parentId, helpArticles.id), isNull(child.deletedAt))),
        ),
      ),
    );
}

/**
 * Soft-deletes each live seeded row whose key left the list, sub pages before their parents, and returns a line for each:
 * `RETIRED`, or `KEPT` with the reason when a person edited it or a live sub page that stays hangs beneath it.
 */
async function retireDropped(
  tx: SeedTransaction,
  present: HelpRow[],
  listed: Set<string>,
): Promise<string[]> {
  const live = present.filter((row) => row.deletedAt === null);
  const dropped = live.filter((row) => row.seedKey !== null && !listed.has(row.seedKey));
  const lines: string[] = [];
  const retired = new Set<string>();
  let pending = dropped.filter((row) => {
    if (!touched(row)) return true;
    lines.push(`KEPT ${row.seedKey}: edited by a person`);
    return false;
  });
  // Each pass retires the rows whose live sub pages are all retired already, so the deepest go first.
  for (;;) {
    const ready = pending.filter((row) =>
      live.every((child) => child.parentId !== row.id || retired.has(child.id)),
    );
    if (ready.length === 0) break;
    for (const row of ready) {
      await tx
        .update(helpArticles)
        .set(applyAudit('delete', {}, BOOTSTRAP_SESSION))
        .where(eq(helpArticles.id, row.id));
      retired.add(row.id);
      lines.push(`RETIRED ${row.seedKey}`);
    }
    pending = pending.filter((row) => !retired.has(row.id));
  }
  for (const row of pending) lines.push(`KEPT ${row.seedKey}: has live sub pages`);
  return lines;
}
