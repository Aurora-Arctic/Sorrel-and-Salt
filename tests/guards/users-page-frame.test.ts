import { describe, expect, it } from 'vitest';
import { readSource } from '../support/repo-scan';

// The keeper Users page does frame work only: it reads the address, asks `getKeeperUsersPage` for everything it
// draws, and draws it. Each name below is one of the reads that service makes in its place.

const PAGE = 'src/app/(shell)/keepers/(people)/users/page.tsx';
const ASSEMBLY = [
  'listUsers',
  'countUsers',
  'providersOf',
  'holdsPasskey',
  'standingAccessPausesOf',
  'standingTimeoutsOf',
  'isPrimaryAdmin',
  'answerOf',
  'readNumberedPage',
  'readOpenedUser',
  'usersForAdmin',
  'membershipsOf',
  'impersonationEnabled',
];

describe('the keeper Users page file', () => {
  it('asks getKeeperUsersPage for its data and calls no read that assembles it itself', () => {
    const page = readSource(PAGE);

    // Precondition: this is the page, guarded and drawing the list.
    expect(page).toMatch(/\brequireAdminSession\(\)/);
    expect(page).toMatch(/<UserList\b/);

    expect(page).toMatch(/\bgetKeeperUsersPage\(/);
    expect(ASSEMBLY.filter((name) => new RegExp(String.raw`\b${name}\b`).test(page))).toEqual([]);
  });
});
