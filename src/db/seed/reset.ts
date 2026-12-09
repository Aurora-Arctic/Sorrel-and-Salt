import { sql } from 'drizzle-orm';
import type { SeedDatabase } from './types';

// The drop half of `db:reset`: drizzle-kit skips every migration its journal
// records as applied, so migrate-then-seed resets nothing. Beside the seed so
// the client exemption set stays at six, taking the handle it is given.

// `[::1]` keeps its brackets in a URL's hostname; `postgres` is the compose service.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'postgres']);

/** A drop refused because the database it names is not on this machine or its compose network. */
export class DropRefused extends Error {
  override name = 'DropRefused';
}

/** @throws {DropRefused} the URL's host is not a local one, whatever `NODE_ENV` says. */
export function assertLocalDropTarget(databaseUrl: string): void {
  let host = '';
  try {
    host = new URL(databaseUrl).hostname;
  } catch {
    // An unreadable URL names no local host.
  }
  if (!LOCAL_HOSTS.has(host)) {
    throw new DropRefused(
      `DropRefused: the database host "${host || '(unreadable)'}" is not local, so its schema is not dropped.`,
    );
  }
}

/**
 * Drops `public` (tables, enums, `set_updated_at()`, pg_trgm; migration 0000 restores the extension, so migrate follows) and `drizzle` (the journal, which
 * left in place would mark every migration applied). `IF EXISTS` on both, so an interrupted reset is a no-op.
 */
export async function dropSchema(db: SeedDatabase): Promise<void> {
  // One transaction: DDL is transactional, so a half-failed drop leaves the
  // database as it was; and `SET LOCAL` reaches only the statements on the
  // same connection.
  await db.transaction(async (tx) => {
    // Silences the one NOTICE per dependent object that CASCADE emits. A
    // constant, so `SET LOCAL` is safe here as it is not for the audit GUC.
    await tx.execute(sql`set local client_min_messages = warning`);

    await tx.execute(sql`drop schema if exists drizzle cascade`);
    await tx.execute(sql`drop schema if exists public cascade`);
    await tx.execute(sql`create schema public`);
  });
}
