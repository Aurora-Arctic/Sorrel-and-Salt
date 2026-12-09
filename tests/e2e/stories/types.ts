import type { StockUnit } from './coven-ingredients';

// Setup written straight to the worker's slot database, bypassing the code under test; beside its two specs, not in tests/e2e/, which holds the harness every spec uses.

export type CovenRole = 'owner' | 'member' | 'viewer';

// Rows go in through the raw client so setup does not depend on the code a story proves (CLAUDE.md, Testing).

export type Role = 'owner' | 'member' | 'viewer';

export interface Coven {
  id: string;
  slug: string;
  users: Record<string, string>;
}

export interface Held {
  ingredientId: string;
  variantId: string;
}

export interface Stock {
  quantity: number;
  unit: StockUnit;
  threshold: number;
}

export interface Jar extends Stock {
  name: string;
  form: string;
  canonicalName?: string;
}

export type Person = { id: string; name: string; email: string };

export type InvitationState = 'pending' | 'accepted' | 'revoked' | 'expired';
