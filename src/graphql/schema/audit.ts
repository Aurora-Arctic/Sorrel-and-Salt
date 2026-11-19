import { canSeeStampAccounts } from '@/lib/audit-stamps';
import { builder } from '../builder';
import type { Stamps } from './types';

// Every audited row surfaces its stamps as `audit: AuditInfo!`, never as flat
// fields on its own type (DESIGN.md §7). The four stamps only: no ordinary
// finder returns a soft-deleted row. The two accounts are null for a viewer the
// identity service does not allow to see them.

export const AuditInfo = builder.objectRef<Stamps>('AuditInfo').implement({
  fields: (t) => ({
    createdAt: t.expose('createdAt', { type: 'DateTime' }),
    createdBy: t.id({
      nullable: true,
      resolve: (stamps, _args, { session }) =>
        canSeeStampAccounts(session) ? stamps.createdBy : null,
    }),
    updatedAt: t.expose('updatedAt', { type: 'DateTime' }),
    updatedBy: t.id({
      nullable: true,
      resolve: (stamps, _args, { session }) =>
        canSeeStampAccounts(session) ? stamps.updatedBy : null,
    }),
  }),
});
