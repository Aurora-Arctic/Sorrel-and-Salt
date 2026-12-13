import type postgres from 'postgres';
import { dimensionOf } from '@/modules/ingredients/schema/units';
import type { StockFixture } from './types';

export async function insertStock(
  sql: postgres.Sql,
  stock: StockFixture,
  author: string,
): Promise<string> {
  const { workspaceId, ingredientId, variantId, unit = null, deleted = false } = stock;
  return sql.begin(async (tx) => {
    await tx`select set_config('app.current_user_id', ${author}, true)`;
    const [row] = await tx`
      insert into inventory_items ${tx({
        workspace_id: workspaceId,
        ingredient_id: ingredientId,
        variant_id: variantId,
        quantity_on_hand: stock.quantityOnHand ?? null,
        unit,
        unit_dimension: unit && dimensionOf(unit),
        low_stock_threshold: stock.lowStockThreshold ?? null,
        created_by: author,
        updated_by: author,
        deleted_at: deleted ? new Date() : null,
        deleted_by: deleted ? author : null,
      })}
      returning id`;
    return row.id as string;
  });
}
