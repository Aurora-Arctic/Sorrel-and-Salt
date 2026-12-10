import { describe } from 'vitest';
import { WORKSPACE_W_ID } from '@/db/seed/standard';
import { A, asUser } from '../../../support/as-user';
import { useTestDatabase } from '../../../support/db/database';
import { run } from '../../../support/graphql/run';
import { itRefusesASearchOverTheCap } from '../../../support/search-cap';

// A coven's member search text: one character over the cap is refused with the limit's message, whatever the text is
// made of, and a text at the cap is answered. The members page cuts its own search to the cap before it asks.

useTestDatabase(() => {});

// A steward of W, whose role may read the members, so a refusal is the cap's.
describe('Workspace.members, as a steward of the coven', () => {
  itRefusesASearchOverTheCap((text) =>
    run(
      asUser(A),
      `query ($id: ID!, $query: String) { workspace(id: $id) { members(query: $query, first: 1) { pageInfo { hasNextPage } } } }`,
      { id: WORKSPACE_W_ID, query: text },
    ),
  );
});
