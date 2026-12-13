import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import postgres from 'postgres';
import { B } from '../support/as-user';
import { importAuth } from '../support/auth-module';
import type { AuthInstance } from '../support/types';
import { useTestDatabase } from '../support/db/database';
import { sessionCookieFor } from '../support/db/session-cookie';
import { ORIGIN } from '../support/constants';

// The Sign Out button, through Better Auth's real endpoint: the session row goes, and the same cookie then
// reads as no one. The Playwright server cannot make this call, since Better Auth refuses the plain-http
// origin the remote browser reaches it on (claude-docs/components/account-menu.md, "Contracts").

let sql: ReturnType<typeof postgres>;

useTestDatabase((client) => {
  sql = client;
});

let auth: AuthInstance;
let requestSession: typeof import('@/lib/request-session');

beforeAll(async () => {
  auth = await importAuth({});
  requestSession = await import('@/lib/request-session');
});

beforeEach(async () => {
  await sql`delete from sessions where user_id = ${B.id}`;
});

const signedInAs = (userId: string) => sessionCookieFor(sql, auth, userId);

describe('signing out', () => {
  it('ends the session, so the same cookie reads as no one', async () => {
    const cookie = await signedInAs(B.id);
    // The precondition: the cookie is B's session.
    expect(await requestSession.sessionFromHeaders(new Headers({ cookie }))).toMatchObject({
      userId: B.id,
    });

    const response = await auth.handler(
      new Request(`${ORIGIN}/api/auth/sign-out`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: ORIGIN, cookie },
        body: '{}',
      }),
    );

    expect(response.status).toBe(200);
    expect(await sql`select 1 from sessions where user_id = ${B.id}`).toHaveLength(0);
    expect(await requestSession.sessionFromHeaders(new Headers({ cookie }))).toBeNull();
  });
});
