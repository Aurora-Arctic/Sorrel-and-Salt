import type { stockOf } from '@/modules/ingredients';

export interface SpellRecipeParams {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export type StockRows = Awaited<ReturnType<typeof stockOf>>[number];
