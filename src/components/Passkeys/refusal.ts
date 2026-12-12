import { notDone } from '../../lib/graphql-failure';

export const RENAME_FAILED = notDone('The passkey', 'renamed');
export const REMOVE_FAILED = notDone('The passkey', 'removed');

export const LAST_WAY_IN =
  'This passkey is your only way to sign in, so it cannot be removed. Add another way first.';

/** The sentence for a refused passkey call: the last-way-in reason, else `fallback`, which names the action. */
export const refusal = (code: unknown, fallback: string): string =>
  code === 'LAST_SIGN_IN_METHOD' ? LAST_WAY_IN : fallback;
