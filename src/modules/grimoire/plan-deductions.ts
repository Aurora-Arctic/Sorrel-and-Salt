import { canConvert, canMeasureAs, unitConvert } from '@/modules/ingredients';
import type { PlanStep, PlanJar, NotDeductedReason, StepPlan } from './plan-deductions-types';

// The one function behind the completion and its preview, so the two cannot disagree. Amounts are held in thousandths,
// the stock columns' scale, so adding and subtracting stay exact.

const SCALE = 1000;
const thousandths = (value: string | number) => Math.round(Number(value) * SCALE);

export function planDeductions(steps: readonly PlanStep[], jars: readonly PlanJar[]): StepPlan[] {
  const jarOf = new Map(jars.map((jar) => [jar.variantId, jar]));
  // What each jar still holds as the plan goes: a spell may lay one form in several steps.
  const remaining = new Map<string, number>();

  return [...steps]
    .sort((a, b) => a.position - b.position)
    .map((step): StepPlan => {
      const stepId = step.id;
      const skip = (reason: NotDeductedReason): StepPlan => ({ kind: 'skip', stepId, reason });

      if (step.ingredientId == null) {
        return step.name != null ? skip('custom') : { kind: 'none', stepId };
      }
      const jar = step.variantId == null ? undefined : jarOf.get(step.variantId);
      if (!jar) return skip('unstocked');
      if (step.quantity == null || step.unit == null) return skip('no-quantity');
      if (jar.quantityOnHand == null || jar.unit == null) return skip('jar-not-measured');

      let need: number;
      if (!canMeasureAs(step.unit, jar.unit)) return skip('units-differ');
      if (canConvert(step.unit, jar.unit)) {
        const converted = unitConvert(Number(step.quantity), step.unit, jar.unit);
        if (!converted.ok) return skip('units-differ');
        need = thousandths(converted.value);
      } else {
        // The same count unit: `unitConvert` refuses every count, so there is nothing to convert.
        need = thousandths(step.quantity);
      }

      const held = remaining.get(jar.id) ?? thousandths(jar.quantityOnHand);
      const taken = Math.min(need, held);
      remaining.set(jar.id, held - taken);
      return {
        kind: 'take',
        stepId,
        inventoryItemId: jar.id,
        amount: taken / SCALE,
        unit: jar.unit,
        shortfall: (need - taken) / SCALE,
        before: held / SCALE,
        lowStockThreshold: jar.lowStockThreshold == null ? null : Number(jar.lowStockThreshold),
      };
    });
}
export type { PlanStep, PlanJar, NotDeductedReason, StepPlan } from './plan-deductions-types';
