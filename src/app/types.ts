import type { StockKey } from '@/modules/ingredients';

import type { listCompendium } from '@/modules/ingredients';

export type AiCatalog = {
  specVersion: string;
  host: { displayName: string };
  entries: {
    identifier: string;
    displayName: string;
    description: string;
    type: string;
    url: string;
    tags: string[];
    representativeQueries?: string[];
    updatedAt?: string;
  }[];
};

export type CompendiumFilter = Parameters<typeof listCompendium>[0];

/** A pair to read; own marks the coven's own entry, whose forms are read in that coven. */
export type StockAsk = StockKey & { own?: boolean };
