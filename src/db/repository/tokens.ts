import { createHash } from 'node:crypto';

/**
 * The hash a link's token is stored and matched as: hex SHA-256, unsalted as a token is `crypto.randomBytes` output with no dictionary to
 * resist. Written once here; the invitation finders take the token, never the hash (claude-docs/db/invitations.md, "Written and read by tier").
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** How Better Auth names a reset link's row in `verifications`: this, then the token. */
export const RESET_IDENTIFIER_PREFIX = 'reset-password:';

/** How long a reset link lasts. Short, because Better Auth stores an ordinary reset token unhashed. */
export const RESET_TOKEN_SECONDS = 15 * 60;

/** Opens the lockout mail's token. Its row is the one reset row stored as a hash, found by this prefix. */
export const LOCKOUT_TOKEN_PREFIX = 'lock.';
export const LOCKOUT_IDENTIFIER_PREFIX = `${RESET_IDENTIFIER_PREFIX}${LOCKOUT_TOKEN_PREFIX}`;

/**
 * Better Auth's `verification.storeIdentifier` hook for the lockout rows: `reset-password:<token>` is stored as
 * `reset-password:lock.<hash of the token>`. The `lock.` marker is kept in the stored form, so a hash read from the
 * table and posted back as a token is hashed again and matches nothing.
 */
export async function hashLockoutIdentifier(identifier: string): Promise<string> {
  return `${LOCKOUT_IDENTIFIER_PREFIX}${hashToken(identifier.slice(RESET_IDENTIFIER_PREFIX.length))}`;
}
