import type { NotFound, Forbidden } from './errors';

export type Refusal = typeof NotFound | typeof Forbidden;
