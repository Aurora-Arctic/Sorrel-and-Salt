import { admin } from 'better-auth/plugins';
import { BOOTSTRAP_USER_ID } from '../db/bootstrap';

// A keeper signs in as a specific user, outside production, through
// Better Auth's `admin` plugin with every endpoint but its two impersonation
// ones removed. See claude-docs/auth/impersonation.md, "Impersonation".

export const IMPERSONATION_PATHS = [
  '/admin/impersonate-user',
  '/admin/stop-impersonating',
] as const;

/**
 * On only where the flag is set and the environment is positively one it serves: Vercel's staging and previews (`VERCEL_ENV` of `preview` or `development`),
 * or a machine off Vercel running `next dev` or a test. Every other value, production and an unnamed environment included, is off.
 * `VERCEL_ENV` rather than `NODE_ENV`, which is `production` in every Vercel build.
 */
export function impersonationEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.ENABLE_IMPERSONATION !== 'true') return false;
  if (env.VERCEL_ENV === undefined)
    return env.NODE_ENV === 'development' || env.NODE_ENV === 'test';
  return env.VERCEL_ENV === 'preview' || env.VERCEL_ENV === 'development';
}

/** Better Auth finds a target by id with no filter of its own, so a removed account or the seed's bootstrap user would be handed over. */
export function impersonationTargetRefused(target: {
  id: string;
  deletedAt?: Date | null;
}): boolean {
  return target.id === BOOTSTRAP_USER_ID || (target.deletedAt ?? null) !== null;
}

/**
 * The `admin` plugin narrowed to impersonation: every other endpoint would write through the adapter outside `withAudit` (`set-role` past the privilege
 * ledger, `remove-user` hard-deleting the primary keeper). The schema keeps `sessions.impersonatedBy` and no ban columns; `allowImpersonatingAdmins` stays off.
 */
export function impersonation() {
  const plugin = admin();
  const { impersonateUser, stopImpersonating } = plugin.endpoints;
  return {
    ...plugin,
    endpoints: { impersonateUser, stopImpersonating },
    schema: { session: plugin.schema.session },
  };
}
