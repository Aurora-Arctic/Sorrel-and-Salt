import { describe } from 'vitest';
import { WORKSPACE_W_ID } from '@/db/seed/standard';
import { A, asUser } from '../../../support/as-user';
import { useTestDatabase } from '../../../support/db/database';
import { run } from '../../../support/graphql/run';
import { itRefusesASearchOverTheCap } from '../../../support/search-cap';

// The grimoire's search text: one character over the cap is refused with the limit's message, whatever the text is
// made of, and a text at the cap is answered. The grimoire page cuts its own search to the cap before it asks.

useTestDatabase(() => {});

// A steward of W, who may read every shared spell and their own private ones, so a refusal is the cap's.
describe('grimoire, as a steward of the coven', () => {
  itRefusesASearchOverTheCap((text) =>
    run(
      asUser(A),
      `query ($workspaceId: ID!, $query: String) { grimoire(workspaceId: $workspaceId, query: $query, first: 1) { pageInfo { hasNextPage } } }`,
      { workspaceId: WORKSPACE_W_ID, query: text },
    ),
  );
});
