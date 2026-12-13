import { seedDemoCovenContent } from './demo-coven-content';
import type { DemoCovenContentReport } from './types';
import { and, eq, isNull, ne, or } from 'drizzle-orm';
import { beginSeedTransaction, insertMissingBy, insertStamped } from './idempotent';
import { DEMO_WORKSPACE_ID, BOOTSTRAP_USER_ID } from '../bootstrap';
import { SIGNED_OUT_SENDER_ID } from '../../lib/support-sender';
import { SYSTEM_ACTOR_ID } from '../../lib/system-actor';
import { slugify } from '../../lib/slugify';
import { users } from '../../modules/identity/schema/users';
import { workspaceSlugs } from '../../modules/coven/schema/workspace-slugs';
import { workspaceMembers, workspaces } from '../../modules/coven/schema/workspaces';
import type { SeedDatabase, SeedRunOptions, SeedTransaction } from './types';

// The demo coven: the one workspace flagged `demo`, with a steward seat for the system user and every keeper and an observer seat for
// everyone else. Reference data, seeded on every environment after the compendium
// (claude-docs/db/demo-scenario.md). Additive: a seat that exists, soft-deleted or not, is left as
// it is, so a person who left stays out.

export const DEMO_COVEN_NAME = 'Sorrel & Salt Demo';

/**
 * The coven, its seats and its contents in a transaction of its own, with the report of what the contents left out. Writes go
 * through the handle the caller gives, not `withAudit`.
 */
export async function seedDemoCoven(
  db: SeedDatabase,
  options: SeedRunOptions = {},
): Promise<DemoCovenContentReport> {
  return beginSeedTransaction(
    db,
    async (tx) => {
      await seedDemoCovenSeats(tx);
      return seedDemoCovenContent(tx);
    },
    options,
  );
}

/**
 * The same seed inside the caller's transaction. Assumes the actor is published and the bootstrap user exists. Refuses, rather
 * than take another slug, when a coven that is not the demo coven holds the demo coven's slug; `freeSlug` is a service's and a
 * seed cannot import one.
 */
export async function seedDemoCovenSeats(tx: SeedTransaction): Promise<void> {
  const workspaceId = await ensureWorkspace(tx);
  if (workspaceId === null) return;
  await ensureAddress(tx, workspaceId);

  const people = await tx
    .select({ id: users.id, role: users.role })
    .from(users)
    // The signed-out support sender and the job actor hold no seat anywhere.
    .where(
      and(
        isNull(users.deletedAt),
        ne(users.id, SIGNED_OUT_SENDER_ID),
        ne(users.id, SYSTEM_ACTOR_ID),
      ),
    );
  const seats = people.map(({ id, role }) => ({
    workspaceId,
    userId: id,
    role: id === BOOTSTRAP_USER_ID || role === 'admin' ? ('owner' as const) : ('viewer' as const),
  }));

  // Keyed on the pair and scoped to this coven, so another coven's seat for the same person is not met.
  await insertMissingBy(tx, workspaceMembers, seats, {
    columns: ['workspaceId', 'userId'],
    where: eq(workspaceMembers.workspaceId, workspaceId),
    toRow: (seat) => ({ ...seat, invitedBy: null }),
  });
}

/** The coven's current address in `workspace_slugs`, once however often the seed runs. */
async function ensureAddress(tx: SeedTransaction, workspaceId: string): Promise<void> {
  const [coven] = await tx
    .select({ slug: workspaces.slug })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  await insertMissingBy(tx, workspaceSlugs, [{ workspaceId, slug: coven.slug }], {
    columns: ['slug'],
    toRow: (address) => address,
  });
}

/** The live demo coven's id, inserting the row when there is none; null when the fixed id is taken by a deleted row. */
async function ensureWorkspace(tx: SeedTransaction): Promise<string | null> {
  const [live] = await tx
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.demo, true));
  if (live) return live.id;

  const slug = slugify(DEMO_COVEN_NAME);
  const [holder] = await tx
    .select({ id: workspaces.id, name: workspaces.name })
    .from(workspaces)
    .where(or(eq(workspaces.slug, slug), eq(workspaces.id, DEMO_WORKSPACE_ID)));
  if (holder?.id === DEMO_WORKSPACE_ID) return null;
  if (holder) {
    throw new Error(
      `The demo coven needs the slug "${slug}", but the coven "${holder.name}" holds it. Rename one of the two and seed again.`,
    );
  }

  await insertStamped(tx, workspaces, [
    { id: DEMO_WORKSPACE_ID, name: DEMO_COVEN_NAME, slug, demo: true },
  ]);
  return DEMO_WORKSPACE_ID;
}
