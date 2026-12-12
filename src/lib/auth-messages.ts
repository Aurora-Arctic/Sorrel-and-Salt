// The sentences the sign-in, password and two-factor forms answer a refused request with, in one place so the same refusal
// reads the same on every screen. Safe in the browser. The new-password sentences are in password-refusals.ts.

export const TOO_MANY_ATTEMPTS = 'Too many attempts. Wait a minute, then try again.';
export const WRONG_CODE = 'That code is wrong. Try again.';
export const WRONG_CREDENTIALS = 'No account matches that email address and password. Try again.';

/** Better Auth answers a rate-limited request with status 429. */
export const rateLimited = (failure: { status?: number }): boolean => failure.status === 429;
