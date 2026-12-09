import type { Unit } from '../ingredients/schema/units';

export interface PlanStep {
  id: string;
  position: number;
  ingredientId: string | null;
  variantId: string | null;
  name: string | null;
  /** `numeric` text from the column, or a number. */
  quantity: string | number | null;
  unit: Unit | null;
}

export interface PlanJar {
  id: string;
  variantId: string;
  quantityOnHand: string | number | null;
  unit: Unit | null;
  /** The Low mark, `numeric` text from the column, or a number. */
  lowStockThreshold: string | number | null;
}

/** `units-differ` is drift since the spell was saved: a unit the jar cannot be measured in. */
export type NotDeductedReason =
  'custom' | 'unstocked' | 'no-quantity' | 'units-differ' | 'jar-not-measured';

export type StepPlan =
  | {
      kind: 'take';
      stepId: string;
      inventoryItemId: string;
      amount: number;
      unit: Unit;
      shortfall: number;
      /** In the jar's unit, as `lowStockThreshold` is. */
      before: number;
      lowStockThreshold: number | null;
    }
  | { kind: 'skip'; stepId: string; reason: NotDeductedReason }
  // Nothing to take, so not a warning.
  | { kind: 'none'; stepId: string };
