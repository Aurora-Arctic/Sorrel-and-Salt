import { describe, expect, it } from 'vitest';
import { SEARCH_TEXT_MAX_LENGTH } from '@/lib/text-limits';
import { useTestDatabase } from '../../../support/db/database';
import { run } from '../../../support/graphql/run';
import { expectAnswerRefusedAt, searchTextOf, textOf } from '../../../support/input-caps';

// The compendium's public search text: one character over the cap is refused with the limit's message, whatever the
// text is made of, and a text at the cap is answered. The page cuts its own search to the cap before it asks.

useTestDatabase(() => {});

const COMPENDIUM = /* GraphQL */ `
  query ($query: String) {
    compendium(query: $query, first: 1) {
      edges {
        node {
          slug
        }
      }
    }
  }
`;

const FACETS = /* GraphQL */ `
  query ($query: String) {
    compendiumFacets(query: $query) {
      withoutReferences
    }
  }
`;

describe.each([
  { field: 'compendium', query: COMPENDIUM },
  { field: 'compendiumFacets', query: FACETS },
])('$field, signed out', ({ query }) => {
  const ask = (text: string) => run(null, query, { query: text });

  it.each([
    ['plain words', textOf],
    ['quoted phrases and exclusions', searchTextOf],
  ])('answers a search of %s at the cap, and refuses one over it', async (_kind, textOfLength) => {
    expect((await ask(textOfLength(SEARCH_TEXT_MAX_LENGTH))).errors).toBeUndefined();

    expectAnswerRefusedAt(
      await ask(textOfLength(SEARCH_TEXT_MAX_LENGTH + 1)),
      ['query'],
      SEARCH_TEXT_MAX_LENGTH,
    );
  });
});
