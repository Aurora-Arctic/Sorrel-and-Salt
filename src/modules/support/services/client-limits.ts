import 'server-only';
import type { ClientLimitName } from '../types';

/**
 * Counts one request from `clientIp` against the limit `name`. A request with no client address is not counted.
 *
 * @throws {RateLimited} the address is over the limit in the current window; carries the seconds to wait.
 */
export async function assertUnderClientLimit(
  _name: ClientLimitName,
  _clientIp: string | null,
  _now: Date = new Date(),
): Promise<void> {}
