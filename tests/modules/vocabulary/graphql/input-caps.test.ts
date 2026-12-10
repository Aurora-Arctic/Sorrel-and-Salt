import { describe } from 'vitest';
import { WORKSPACE_W_ID } from '@/db/seed/standard';
import { A, asUser } from '../../../support/as-user';
import { useTestDatabase } from '../../../support/db/database';
import { run } from '../../../support/graphql/run';
import { itRefusesASearchOverTheCap } from '../../../support/search-cap';

// The vocabulary fields' search text: one character over the cap is refused with the limit's message, whatever the
// text is made of, and a text at the cap is answered.

useTestDatabase(() => {});

const PAGE = 'pageInfo { hasNextPage }';

// The curated lists are open to anyone, so a signed-out caller is refused for the cap alone.
describe.each(['categories', 'deities', 'ingredientFormValues', 'celestialBodies', 'zodiacSigns'])(
  '%s, signed out',
  (field) => {
    itRefusesASearchOverTheCap((text) =>
      run(null, `query ($query: String) { ${field}(query: $query, first: 1) { ${PAGE} } }`, {
        query: text,
      }),
    );
  },
);

// A steward of W, who may read the coven's ingredients the suggestions draw on, so a refusal is the cap's.
describe.each([
  'celestialBodySuggestions',
  'zodiacSuggestions',
  'formSuggestions',
  'deitySuggestions',
])('%s, as a steward of the coven', (field) => {
  itRefusesASearchOverTheCap((text) =>
    run(
      asUser(A),
      `query ($workspaceId: ID, $query: String) { ${field}(workspaceId: $workspaceId, query: $query, first: 1) { ${PAGE} } }`,
      { workspaceId: WORKSPACE_W_ID, query: text },
    ),
  );
});
