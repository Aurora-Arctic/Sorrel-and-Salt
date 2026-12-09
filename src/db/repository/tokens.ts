import { createHash } from 'node:crypto';

/**
 * The hash a link's token is stored and matched as: hex SHA-256, unsalted as a token is `crypto.randomBytes` output with no dictionary to
 * resist. Written once here; the invitation finders take the token, never the hash (claude-docs/db/invitations.md, "Written and read by tier").
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** How Better Auth names a reset link's row in `verifications`: this, then the token. Its `storeIdentifier` override is keyed on it. */
export const RESET_IDENTIFIER_PREFIX = 'reset-password:';

/** How long a reset link lasts. */
export const RESET_TOKEN_SECONDS = 15 * 60;

/**
 * The identifier a reset token is stored under: Better Auth's own `hashed` form of `reset-password:<token>`, base64url
 * SHA-256 with no prefix. Its plain-identifier fallback always looks for the prefix, so a stored hash posted back, with
 * or without it, finds nothing.
 */
export function hashResetIdentifier(token: string): string {
  return createHash('sha256').update(`${RESET_IDENTIFIER_PREFIX}${token}`).digest('base64url');
}
