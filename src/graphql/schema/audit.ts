import { canSeeStampAccounts } from '@/lib/audit-stamps';
import { builder } from '../builder';
import type { AuditedRow } from './types';

// Every audited row surfaces its stamps as `audit: AuditInfo!`, never as flat
// fields on its own type (DESIGN.md §7). The four stamps only: no ordinary
// finder returns a soft-deleted row. The two accounts are null for a viewer
// `canSeeStampAccounts` does not allow to see them.

export const AuditInfo = builder.objectRef<AuditedRow>('AuditInfo').implement({
  fields: (t) => ({
    createdAt: t.expose('createdAt', { type: 'DateTime' }),
    createdBy: t.id({
      nullable: true,
      resolve: (stamps, _args, { session }) =>
        canSeeStampAccounts(session, stamps.workspaceId === null) ? stamps.createdBy : null,
    }),
    updatedAt: t.expose('updatedAt', { type: 'DateTime' }),
    updatedBy: t.id({
      nullable: true,
      resolve: (stamps, _args, { session }) =>
        canSeeStampAccounts(session, stamps.workspaceId === null) ? stamps.updatedBy : null,
    }),
  }),
});
