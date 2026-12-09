import type {
  KeeperNamedPerson,
  KeeperUserCoven,
  KeeperUserRow,
  SanctionRow,
} from '@/modules/identity';

export interface OpenedUserParts {
  user: Omit<KeeperUserRow, 'supportTimeout' | 'accessPause'>;
  memberships: readonly KeeperUserCoven[];
  timeouts: readonly (SanctionRow & { note: string })[];
  /** Undefined where no one pauses the account: the primary keeper's and the asking keeper's own. */
  pauses: readonly SanctionRow[] | undefined;
  named: ReadonlyMap<string, KeeperNamedPerson>;
}
