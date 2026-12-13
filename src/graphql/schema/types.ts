import type { auditStampColumns } from '@/modules/identity/schema/users';

export type Stamps = {
  [K in keyof typeof auditStampColumns]: (typeof auditStampColumns)[K]['_']['data'];
};

/** An audited row as `AuditInfo` receives it: a row read under the compendium tier carries `workspaceId: null`. */
export type AuditedRow = Stamps & { workspaceId?: string | null };
