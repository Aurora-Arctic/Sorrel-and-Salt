import { getSessionFromCtx } from 'better-auth/api';

type Context = Parameters<typeof getSessionFromCtx>[0];

/**
 * Ends every session of the caller's account but the one making the request, the way Better Auth's own
 * `/revoke-other-sessions` does. Called here and not through that endpoint because the three events that
 * use it run inside another endpoint's hook.
 */
export async function revokeOtherSessions(ctx: Context): Promise<void> {
  const current = await getSessionFromCtx(ctx);
  if (!current) return;
  const sessions = await ctx.context.internalAdapter.listSessions(current.user.id);
  await Promise.all(
    sessions
      .filter((session) => session.token !== current.session.token)
      .map((session) => ctx.context.internalAdapter.deleteSession(session.token)),
  );
}
