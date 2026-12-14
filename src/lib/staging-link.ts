/**
 * The same user's panel on staging, drawn on production only: staging's copy keeps every user's id, so the
 * id alone finds them. Production is `VERCEL_ENV`, as `impersonationEnabled` reads it, not `NODE_ENV`, which is `production` on staging too.
 * Undefined anywhere else, or while `STAGING_ORIGIN` is unset or empty.
 */
export function stagingUserHref(
  id: string,
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const origin = env.STAGING_ORIGIN;
  if (env.VERCEL_ENV !== 'production' || !origin) return undefined;
  return `${origin}/keepers/users?user=${id}`;
}
