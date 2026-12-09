import type { IngredientDetail } from '@/modules/ingredients';
import { shortDayInZone } from '@/lib/utc';

/** The day a stored review time falls on, in UTC so the server's zone cannot move it. */
export const reviewDay = (at: string): string => shortDayInZone(new Date(at), 'UTC');

export function reviewedAtOf({
  entry,
}: Pick<IngredientDetail, 'entry'>): string | null | undefined {
  if (entry.workspaceId !== null) return undefined;
  const at: Date | string | null | undefined = entry.curatorReviewedAt;
  if (!at) return null;
  const moment = new Date(at);
  return Number.isNaN(moment.getTime()) ? null : moment.toISOString();
}
