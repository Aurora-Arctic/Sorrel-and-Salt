import type { rolePermits } from '@/modules/coven';

export type Statement = Parameters<typeof rolePermits>[1];
