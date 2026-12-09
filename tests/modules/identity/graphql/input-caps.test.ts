import { describe } from 'vitest';
import { E, asUser } from '../../../support/as-user';
import { useTestDatabase } from '../../../support/db/database';
import { run } from '../../../support/graphql/run';
import { itRefusesASearchOverTheCap } from '../../../support/search-cap';

// The keeper lists' search text: one character over the cap is refused with the limit's message, whatever the text is
// made of, and a text at the cap is answered. Each keeper page cuts its own search to the cap before it asks.

useTestDatabase(() => {});

const PAGE = 'pageInfo { hasNextPage }';

// A site keeper, the one role each field and its service let through, so a refusal is the cap's.
describe.each([
  {
    field: 'users',
    query: `query ($query: String) { users(query: $query, first: 1) { ${PAGE} } }`,
  },
  {
    field: 'privilegeChanges',
    query: `query ($query: String) { privilegeChanges(query: $query, first: 1) { ${PAGE} } }`,
  },
  {
    field: 'cardArrivals',
    query: `query ($query: String) { cardArrivals(query: $query, first: 1) { ${PAGE} } }`,
  },
  { field: 'cardArrivalsCsv', query: `query ($query: String) { cardArrivalsCsv(query: $query) }` },
])('$field, as a site keeper', ({ query }) => {
  itRefusesASearchOverTheCap((text) => run(asUser(E), query, { query: text }));
});

// The batch box is the invitation cards list's search, so it takes the same cap.
describe('invitationCardBatches, as a site keeper', () => {
  itRefusesASearchOverTheCap(
    (text) =>
      run(
        asUser(E),
        `query ($batch: String) { invitationCardBatches(batch: $batch, first: 1) { ${PAGE} } }`,
        { batch: text },
      ),
    ['batch'],
  );
});
