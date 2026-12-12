import { randomBytes } from 'node:crypto';
import type postgres from 'postgres';
import { signed } from '../../e2e/session-cookie';
import type { AuthInstance } from '../types';

/** Signed with the auth instance's own secret, as Better Auth would set it. */
export async function sessionCookieFor(
  sql: postgres.Sql,
  auth: AuthInstance,
  userId: string,
): Promise<string> {
  const context = await auth.$context;
  const token = randomBytes(24).toString('base64url');
  await sql`
    insert into sessions (token, user_id, expires_at, updated_at)
    values (${token}, ${userId}, now() + interval '1 day', now())
  `;
  return `${context.authCookies.sessionToken.name}=${signed(token, context.secret)}`;
}
