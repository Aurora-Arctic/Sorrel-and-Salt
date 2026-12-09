import type { WORKSPACE_STATEMENTS } from '@/modules/coven';

// Each cell is the access check's own answer: the table asks `rolePermits` for every statement and every role.

export type Resource = keyof typeof WORKSPACE_STATEMENTS;
