import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OpenedUser } from '@/app/(shell)/keepers/(people)/users/types';
import { requireCuratorSession } from '../../../../support/request-session';

vi.mock('@/lib/request-session', () => import('../../../../support/request-session'));

// The page's reads, so the test sees which it makes and nothing reaches a service.
const readRequests = vi.fn();
const readViewCounts = vi.fn();
const readOpened = vi.fn();
vi.mock('@/app/(shell)/keepers/support/reads', () => ({
  readRequests,
  readViewCounts,
  readOpened,
}));
const readOpenedUser = vi.fn();
vi.mock('@/app/(shell)/keepers/(people)/users/opened-user', () => ({ readOpenedUser }));
const readPauseState = vi.fn();
vi.mock('@/app/(shell)/keepers/(people)/pause-state', () => ({ readPauseState }));

const { default: SupportPage } = await import('@/app/(shell)/keepers/support/page');

const KEEPER = { userId: '6f1c2d4e-9b8a-4c3d-8e7f-0a1b2c3d4e5f', role: 'admin' } as const;
const CURATOR = { userId: '8b3c4d5e-6f7a-4b2c-8d9e-0f1a2b3c4d5e', role: 'curator' } as const;
const USER_ID = '7a2b3c4d-5e6f-4a1b-9c8d-7e6f5a4b3c2d';
const STAGING = 'https://staging.fixture.test';
const TO_STAGING = `${STAGING}/keepers/users?user=${USER_ID}`;

const OPENED: OpenedUser = {
  heading: { title: 'Bo Fixturewort', eyebrow: 'User' },
  user: {
    id: USER_ID,
    name: 'Bo Fixturewort',
    email: 'bo@fixture.test',
    emailVerified: true,
    role: 'user',
    primaryAdmin: false,
    canCreateWorkspace: false,
    providers: [],
    hasPasskey: false,
    createdAt: new Date('2026-02-03T04:05:06Z'),
    agreedTermsVersion: null,
    agreedDisclaimerVersion: null,
    agreedEthicsVersion: null,
  },
  memberships: [],
  timeouts: [],
  pauses: undefined,
};

const linksToStaging = () =>
  screen.queryAllByRole('link').filter((link) => link.getAttribute('href') === TO_STAGING);

async function renderPage(params: Record<string, string>) {
  render(await SupportPage({ searchParams: Promise.resolve(params) }));
}

beforeEach(() => {
  // Every condition of the link holds but the viewer's role.
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubEnv('STAGING_ORIGIN', STAGING);
  requireCuratorSession.mockReset();
  readRequests.mockReset();
  readRequests.mockResolvedValue({
    requests: [],
    pageInfo: { startCursor: null, endCursor: null, hasNextPage: false, hasPreviousPage: false },
    position: { page: 1, pages: 1 },
  });
  readViewCounts.mockReset();
  readViewCounts.mockResolvedValue(undefined);
  readOpened.mockReset();
  readOpenedUser.mockReset();
  readOpenedUser.mockResolvedValue(OPENED);
  readPauseState.mockReset();
  readPauseState.mockResolvedValue({ paused: false, canToggle: false });
});
afterEach(() => vi.unstubAllEnvs());

// The Support page is open to curators too, and opens the Users page's modal over itself: the
// link to staging must reach a keeper only.
describe('the /keepers/support page, the user modal and its link to staging', () => {
  it('opens the user ?user= names for a keeper, linked to the same user on staging', async () => {
    requireCuratorSession.mockResolvedValue(KEEPER);
    await renderPage({ user: USER_ID });

    expect(readOpenedUser).toHaveBeenCalledExactlyOnceWith(KEEPER, USER_ID);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(linksToStaging()).toHaveLength(1);
  });

  it('reads no user, opens no modal and draws no link to staging for a curator', async () => {
    requireCuratorSession.mockResolvedValue(CURATOR);
    await renderPage({ user: USER_ID });

    expect(readRequests).toHaveBeenCalled();
    expect(readOpenedUser).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(linksToStaging()).toHaveLength(0);
  });
});
