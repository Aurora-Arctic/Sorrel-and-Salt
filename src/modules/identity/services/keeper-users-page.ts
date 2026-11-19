import 'server-only';
import type { Session } from '../../../lib/session';
import type { KeeperUsersPage, KeeperUsersQuery } from '../types';

/**
 * @throws {Forbidden} the session's role is not `admin`.
 */
export async function getKeeperUsersPage(
  session: Session,
  ask: KeeperUsersQuery,
): Promise<KeeperUsersPage> {
  void session;
  void ask;
  throw new Error('Not implemented');
}
