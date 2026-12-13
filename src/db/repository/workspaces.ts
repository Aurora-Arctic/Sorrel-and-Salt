import { and, eq, inArray } from 'drizzle-orm';
import { workspaces } from '../../modules/coven/schema/workspaces';
import { notSoftDeleted } from './predicates';
import type { SiteAdmin } from '@/modules/identity';
import { selectFrom, selectOne, whenIds } from './select';

/**
 * The live demo coven, or none where the seed has not run. A read that takes no proof: it names the one coven every account is
 * seated in, so no caller holds a membership to show, and the index's export list is pinned.
 */
export function findDemoWorkspace(): Promise<typeof workspaces.$inferSelect | undefined> {
  return selectOne(workspaces, and(notSoftDeleted(workspaces), eq(workspaces.demo, true)));
}

/**
 * The name and slug of each live coven among these ids, under the `SiteAdmin` proof: a keeper may see which covens a user
 * sits in, by name alone (claude-docs/design-decisions/auth.md, "A site keeper sees which covens a user belongs to").
 */
export async function findCovenNamesFor(
  _admin: SiteAdmin,
  ids: readonly string[],
): Promise<Pick<typeof workspaces.$inferSelect, 'id' | 'name' | 'slug'>[]> {
  const rows = await whenIds(ids, () =>
    selectFrom(workspaces, and(notSoftDeleted(workspaces), inArray(workspaces.id, [...ids]))),
  );
  return rows.map(({ id, name, slug }) => ({ id, name, slug }));
}
