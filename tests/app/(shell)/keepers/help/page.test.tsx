import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SEARCH_TEXT_MAX_LENGTH } from '@/lib/text-limits';
import { requireAdminSession } from '../../../../support/request-session';

// The `/keepers/help` search: a `q` longer than the cap is searched by its first characters, so the read never sees an
// over-long text, and the search box says so in its description. Which rows a search finds is
// tests/modules/help/services/help-guides.test.ts's.

vi.mock('@/lib/request-session', () => import('../../../../support/request-session'));
vi.mock('next/navigation', async () => ({
  ...(await import('../../../../support/next-navigation')),
  usePathname: () => '/keepers/help',
  useSearchParams: () => new URLSearchParams(),
}));

const listKeeperHelpArticles = vi.fn();
const readKeeperHelpArticle = vi.fn();
vi.mock('@/modules/help', () => ({ listKeeperHelpArticles, readKeeperHelpArticle }));

const { default: KeepersHelpPage } = await import('@/app/(shell)/keepers/help/page');

const ADMIN = { userId: '6f1c2d4e-9b8a-4c3d-8e7f-0a1b2c3d4e5f', role: 'admin' } as const;

const open = async (q: string) =>
  render(await KeepersHelpPage({ searchParams: Promise.resolve({ q }) }));

/** The search text of every read that searched. */
const searched = () =>
  listKeeperHelpArticles.mock.calls
    .map(([, filter]) => (filter as { query?: string | null }).query)
    .filter((query) => query !== undefined);

const box = () => screen.getByRole('searchbox', { name: 'Search Help' });

beforeEach(() => {
  requireAdminSession.mockReset();
  requireAdminSession.mockResolvedValue(ADMIN);
  listKeeperHelpArticles.mockReset();
  listKeeperHelpArticles.mockResolvedValue([]);
  readKeeperHelpArticle.mockReset();
});

describe('/keepers/help search', () => {
  it('searches with the first characters up to the cap of a longer q, and describes the box', async () => {
    const kept = 'a'.repeat(SEARCH_TEXT_MAX_LENGTH);

    await open(`${kept}${'b'.repeat(50)}`);

    expect(searched()).toEqual([kept]);
    expect(box()).toHaveAccessibleDescription();
  });

  it('searches with a q at the cap whole, and leaves the box undescribed', async () => {
    const whole = 'a'.repeat(SEARCH_TEXT_MAX_LENGTH);

    await open(whole);

    expect(searched()).toEqual([whole]);
    expect(box()).not.toHaveAccessibleDescription();
  });
});
