import type {
  KeeperNamedPerson,
  KeeperOpenedUser,
  KeeperSanctionEntry,
  KeeperUserCoven,
  KeeperUserRow,
  SanctionRow,
} from '@/modules/identity';

// The one place the opened-user modal's data is put together, shared by the identity service and the pages that read the
// same pieces through other services: they differ in how they read, never in what they build.

/** The ids a set of sanctions names, each once. */
export function sanctionPeople(rows: readonly SanctionRow[]): string[] {
  return [
    ...new Set(rows.flatMap((row) => [row.createdBy, row.liftedBy]).filter((id) => id !== null)),
  ];
}

export function sanctionEntriesOf(
  rows: readonly SanctionRow[],
  named: ReadonlyMap<string, KeeperNamedPerson>,
): KeeperSanctionEntry[] {
  const person = (id: string | null) => (id && named.get(id)) || null;
  return rows.map((row) => ({
    id: row.id,
    until: row.until,
    note: row.note,
    createdAt: row.createdAt,
    liftedAt: row.liftedAt,
    setBy: person(row.createdBy),
    liftedBy: person(row.liftedBy),
  }));
}

export interface OpenedUserParts {
  user: Omit<KeeperUserRow, 'supportTimeout' | 'accessPause'>;
  memberships: readonly KeeperUserCoven[];
  timeouts: readonly (SanctionRow & { note: string })[];
  /** Undefined where no one pauses the account: the primary keeper's and the asking keeper's own. */
  pauses: readonly SanctionRow[] | undefined;
  named: ReadonlyMap<string, KeeperNamedPerson>;
}

export function keeperOpenedUserOf(parts: OpenedUserParts): KeeperOpenedUser {
  return {
    user: parts.user,
    memberships: parts.memberships,
    timeouts: sanctionEntriesOf(parts.timeouts, parts.named).map((entry, index) => ({
      ...entry,
      note: parts.timeouts[index]?.note ?? '',
    })),
    pauses: parts.pauses && sanctionEntriesOf(parts.pauses, parts.named),
  };
}

/** The facts of a user the list and the modal both show, from the row and what was read beside it. */
export function keeperUserOf(
  row: Omit<
    KeeperUserRow,
    'providers' | 'hasPasskey' | 'primaryAdmin' | 'supportTimeout' | 'accessPause'
  >,
  read: { providers: readonly string[]; hasPasskey: boolean; primaryAdmin: boolean },
): Omit<KeeperUserRow, 'supportTimeout' | 'accessPause'> {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    canCreateWorkspace: row.canCreateWorkspace,
    createdAt: row.createdAt,
    emailVerified: row.emailVerified,
    agreedTermsVersion: row.agreedTermsVersion,
    agreedDisclaimerVersion: row.agreedDisclaimerVersion,
    agreedEthicsVersion: row.agreedEthicsVersion,
    ...read,
  };
}
