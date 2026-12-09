import { describe } from 'vitest';
import { WORKSPACE_W_ID } from '@/db/seed/standard';
import { A, asUser } from '../../../support/as-user';
import { useTestDatabase } from '../../../support/db/database';
import { run } from '../../../support/graphql/run';
import { itRefusesASearchOverTheCap } from '../../../support/search-cap';

// The ingredient fields' search text: one character over the cap is refused with the limit's message, whatever the
// text is made of, and a text at the cap is answered. A page cuts its own search to the cap before it asks, and a
// type-ahead cuts what it sends.

useTestDatabase(() => {});

const PAGE = 'pageInfo { hasNextPage }';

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
  itRefusesASearchOverTheCap((text) => run(null, query, { query: text }));
});

// A steward of W, who may read every ingredient the field lists, so a refusal is the cap's and not the seat's.
describe.each([
  {
    field: 'workspaceIngredients',
    query: `query ($workspaceId: ID!, $query: String) { workspaceIngredients(workspaceId: $workspaceId, query: $query, first: 1) { ${PAGE} } }`,
  },
  {
    field: 'workspaceIngredientFacets',
    query: `query ($workspaceId: ID!, $query: String) { workspaceIngredientFacets(workspaceId: $workspaceId, query: $query) { categories { count } } }`,
  },
  {
    field: 'ingredientSuggestions',
    query: `query ($workspaceId: ID!, $query: String) { ingredientSuggestions(workspaceId: $workspaceId, query: $query, first: 1) { ${PAGE} } }`,
  },
  {
    field: 'commonNameSuggestions',
    query: `query ($workspaceId: ID, $query: String) { commonNameSuggestions(workspaceId: $workspaceId, query: $query, first: 1) { ${PAGE} } }`,
  },
  {
    field: 'referenceSuggestions',
    query: `query ($workspaceId: ID, $query: String) { referenceSuggestions(workspaceId: $workspaceId, query: $query, first: 1) { ${PAGE} } }`,
  },
])('$field, as a steward of the coven', ({ query }) => {
  itRefusesASearchOverTheCap((text) =>
    run(asUser(A), query, { workspaceId: WORKSPACE_W_ID, query: text }),
  );
});
