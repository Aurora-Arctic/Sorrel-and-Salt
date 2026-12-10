import { describe, expect, it } from 'vitest';
import { WORKSPACE_W_ID } from '@/db/seed/standard';
import { NotFound } from '@/lib/errors';
import { TITLE_MAX_LENGTH } from '@/lib/text-limits';
import type { PageRequest } from '@/lib/types';
import {
  compendiumFacetsHeldIn,
  findPossibleDuplicates,
  saveStock,
  suggestIngredients,
} from '@/modules/ingredients';
import { FILTER_LIST_LIMIT, STOCK_BATCH_LIMIT } from '@/modules/ingredients/validation/limits';
import { A, asUser } from '../../../support/as-user';
import { useTestDatabase } from '../../../support/db/database';
import { expectRefusedAt, refusalOf, rowIds, textOf } from '../../../support/input-caps';

// The arguments these services take with no schema of their own: each over its cap is refused as invalid input at the argument,
// before anything is read, and at its cap gets as far as it would have without one.

useTestDatabase(() => {});

const PAGE: PageRequest = { limit: 25, inverted: false };

describe('saveStock', () => {
  // A steward of W may write its stock, so a refusal is the cap's; an ingredient that names nothing makes every id unknown.
  const [ingredientId] = rowIds(1);
  const batchOf = (list: 'create' | 'update' | 'delete', count: number) => {
    const ids = rowIds(count);
    return {
      create: list === 'create' ? ids.map((variantId) => ({ variantId, input: {} })) : [],
      update: list === 'update' ? ids.map((id) => ({ id, input: {} })) : [],
      delete: list === 'delete' ? ids : [],
    };
  };

  it.each(['create', 'update', 'delete'] as const)(
    'refuses more jars to %s than the cap, and reads the ids of a batch at the cap',
    async (list) => {
      const save = (count: number) =>
        saveStock(asUser(A), WORKSPACE_W_ID, ingredientId!, batchOf(list, count));

      expect(await refusalOf(save(STOCK_BATCH_LIMIT))).toBeInstanceOf(NotFound);
      await expectRefusedAt(save(STOCK_BATCH_LIMIT + 1), [list]);
    },
  );
});

describe('findPossibleDuplicates', () => {
  it('refuses a name over the names cap, and searches one at it', async () => {
    const search = (length: number) =>
      findPossibleDuplicates(asUser(A), WORKSPACE_W_ID, textOf(length), PAGE);

    expect(await refusalOf(search(TITLE_MAX_LENGTH))).toBeUndefined();
    await expectRefusedAt(search(TITLE_MAX_LENGTH + 1), ['name']);
  });
});

describe('suggestIngredients', () => {
  // The form names a variant's form, which the names cap holds; the query beside it is a search phrase, capped elsewhere.
  it('refuses a form over the names cap, and suggests for one at it', async () => {
    const suggest = (length: number) =>
      suggestIngredients(asUser(A), WORKSPACE_W_ID, 'Testwort', PAGE, textOf(length));

    expect(await refusalOf(suggest(TITLE_MAX_LENGTH))).toBeUndefined();
    await expectRefusedAt(suggest(TITLE_MAX_LENGTH + 1), ['form']);
  });
});

describe('compendiumFacetsHeldIn', () => {
  // W is A's own coven, so the pick holds one coven the read would prove.
  const covens = (count: number) => ({ covenIds: [WORKSPACE_W_ID, ...rowIds(count - 1)] });

  it('refuses more covens than the filter cap, and counts a pick at it', async () => {
    const count = (picked: number) => compendiumFacetsHeldIn(asUser(A), covens(picked), {});

    expect(await refusalOf(count(FILTER_LIST_LIMIT))).toBeUndefined();
    await expectRefusedAt(count(FILTER_LIST_LIMIT + 1), ['covenIds']);
  });
});
