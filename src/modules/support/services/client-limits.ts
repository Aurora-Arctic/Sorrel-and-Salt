import 'server-only';
import { withAudit } from '../../../db/repository';
import { RateLimited } from '../../../lib/errors';
import { SIGNED_OUT_SENDER_ID } from '../../../lib/support-sender';
import { clientCountKey } from '../../../lib/send-count-key';
import type { ClientLimitName } from '../types';

/** Each per-client limit: the requests one address may make in a window of seconds. */
const CLIENT_LIMITS: Record<ClientLimitName, { limit: number; windowSeconds: number }> = {
  graphql: { limit: 100, windowSeconds: 10 },
  compendium: { limit: 30, windowSeconds: 10 },
  'help-search': { limit: 30, windowSeconds: 10 },
};

/**
 * Counts one request from `clientIp` against the limit `name`. A request with no client address is not counted.
 *
 * @throws {RateLimited} the address is over the limit in the current window; carries the seconds to wait.
 */
export async function assertUnderClientLimit(
  name: ClientLimitName,
  clientIp: string | null,
  now: Date = new Date(),
): Promise<void> {
  if (!clientIp) return;
  const { limit, windowSeconds } = CLIENT_LIMITS[name];
  // Stamped as the signed-out stand-in: no session exists on these paths.
  const counted = await withAudit({ userId: SIGNED_OUT_SENDER_ID }, (write) =>
    write.countClientRequest(clientCountKey(`${name}|${clientIp}`), now, windowSeconds),
  );
  // The whole window is the wait: the count keeps no finer a clock than its start.
  if (counted > limit) throw new RateLimited(windowSeconds);
}
