import { describe } from 'vitest';
import { E, asUser } from '../../../support/as-user';
import { useTestDatabase } from '../../../support/db/database';
import { run } from '../../../support/graphql/run';
import { itRefusesASearchOverTheCap } from '../../../support/search-cap';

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
  itRefusesASearchOverTheCap((text) => run(who(), query, { query: text }));
});
