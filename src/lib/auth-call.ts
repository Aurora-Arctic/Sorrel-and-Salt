import type { AuthFailure } from './types';

/** Better Auth answers `{ error }` for a refusal and throws for a dropped connection; this turns the throw into an empty `error`. Kept apart from `auth-client` so component tests that mock the client keep it. */
export function settled<T>(call: Promise<T>): Promise<T | { data: null; error: AuthFailure }> {
  return call.catch(() => ({ data: null, error: {} }));
}
