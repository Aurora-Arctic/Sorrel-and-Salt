import { createHash } from 'node:crypto';
import { delay, http, HttpResponse } from 'msw';
import type { AuthInstance, PostedForm } from './types';
import { ORIGIN } from './constants';

const PWNED_RANGE = 'https://api.pwnedpasswords.com/range/:prefix';

export function sha1Hex(password: string): string {
  return createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
}

export function pwnedRange(breached: readonly string[], requests: Request[]) {
  return http.get(PWNED_RANGE, ({ request, params }) => {
    requests.push(request.clone());
    const prefix = String(params.prefix);
    const lines = breached
      .map(sha1Hex)
      .filter((hash) => hash.startsWith(prefix))
      .map((hash) => `${hash.slice(5)}:52`);
    lines.push(`${'0'.repeat(35)}:0`);
    return HttpResponse.text(lines.join('\r\n'));
  });
}

export const pwnedUnreachable = () => http.get(PWNED_RANGE, () => HttpResponse.error());

export const pwnedHanging = () =>
  http.get(PWNED_RANGE, async () => {
    await delay('infinite');
    return HttpResponse.text('');
  });

export function post(
  auth: AuthInstance,
  path: string,
  body: unknown,
  cookie?: string,
): Promise<Response> {
  return auth.handler(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN, ...(cookie && { cookie }) },
      body: JSON.stringify(body),
    }),
  );
}

export function get(auth: AuthInstance, path: string, cookie?: string): Promise<Response> {
  return auth.handler(
    new Request(`${ORIGIN}/api/auth${path}`, { headers: cookie ? { cookie } : {} }),
  );
}

/** Posts a token and a new password to Better Auth's reset. */
export function resetWith(
  auth: AuthInstance,
  token: string,
  newPassword: string,
): Promise<Response> {
  return post(auth, '/reset-password', { token, newPassword });
}

/** The token a mailed reset link carries. */
export function resetTokenIn(text: string): string | undefined {
  return text.match(/\/reset-password\/([^\s\]?]+)/)?.[1];
}

const RESET_PREFIX = 'reset-password:';

/**
 * Posts each stored identifier to the reset as a token, whole and with Better Auth's `reset-password:` prefix removed:
 * Better Auth looks a token up by its plain identifier too when the hashed one finds nothing, so a stored form a person
 * can post back is a usable token.
 */
export async function postStoredIdentifiers(
  auth: AuthInstance,
  identifiers: readonly string[],
  newPassword: string,
): Promise<PostedForm[]> {
  const forms = identifiers.flatMap((identifier) =>
    identifier.startsWith(RESET_PREFIX)
      ? [identifier, identifier.slice(RESET_PREFIX.length)]
      : [identifier],
  );
  const answers: PostedForm[] = [];
  for (const form of forms) {
    const response = await resetWith(auth, form, newPassword);
    const body = (await response.json().catch(() => null)) as { code?: string } | null;
    answers.push({ form, status: response.status, code: body?.code });
  }
  return answers;
}

/** Whether the session the Cookie header carries is still live, read through Better Auth's own `/get-session`. */
export async function isSignedIn(auth: AuthInstance, cookie: string): Promise<boolean> {
  const response = await get(auth, '/get-session', cookie);
  return ((await response.json()) as { user?: unknown } | null)?.user !== undefined;
}
