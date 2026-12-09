import { describe, expect, it } from 'vitest';
import { SEARCH_TEXT_MAX_LENGTH } from '@/lib/text-limits';
import { E, asUser } from '../../../support/as-user';
import { useTestDatabase } from '../../../support/db/database';
import { run } from '../../../support/graphql/run';
import { expectAnswerRefusedAt, searchTextOf, textOf } from '../../../support/input-caps';

// The search text the help fields take: one character over the cap is refused with the limit's message, whatever the
// text is made of, and a text at the cap is answered. A page cuts its own search to the cap before it asks.

useTestDatabase(() => {});

const SEARCH = /* GraphQL */ `
  query ($query: String!) {
    helpSearch(query: $query, first: 1) {
      edges {
        node {
          slug
        }
      }
    }
  }
`;

const KEEPER_SEARCH = /* GraphQL */ `
  query ($query: String) {
    keeperHelpArticles(query: $query, first: 1) {
      edges {
        node {
          title
        }
      }
    }
  }
`;

describe.each([
  { field: 'helpSearch', who: () => null, query: SEARCH },
  // A keeper, so the field's own scope lets the search through and a refusal is the cap's.
  { field: 'keeperHelpArticles', who: () => asUser(E), query: KEEPER_SEARCH },
])('$field', ({ who, query }) => {
  const ask = (text: string) => run(who(), query, { query: text });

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
