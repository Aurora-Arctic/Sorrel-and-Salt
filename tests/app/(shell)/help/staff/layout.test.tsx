import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireCuratorSession } from '../../../../support/request-session';

// The staff help pages are linked from the Keepers nav, so they draw inside the Keepers frame: the context row
// led by Keepers, with the Keepers nav marking Staff Help as the page you are on (claude-docs/components/app-shell.md).
// The guard and the support count are mocked, as in tests/app/(shell)/keepers/layout.test.tsx.

vi.mock('@/lib/request-session', () => import('../../../../support/request-session'));
const countSupportViews = vi.fn();
vi.mock('@/modules/support', () => ({ countSupportViews }));
const pathname = vi.fn<() => string>();
vi.mock('next/navigation', async () => ({
  ...(await import('../../../../support/next-navigation')),
  usePathname: () => pathname(),
}));

const { default: StaffHelpLayout } = await import('@/app/(shell)/help/staff/layout');

const CURATOR = { userId: '6f1c2d4e-9b8a-4c3d-8e7f-0a1b2c3d4e5f', role: 'curator' } as const;

const nav = () => screen.getByRole('navigation', { name: 'Keepers' });

beforeEach(() => {
  requireCuratorSession.mockReset().mockResolvedValue(CURATOR);
  countSupportViews.mockReset().mockResolvedValue({ needs_staff: 0 });
});

describe('the /help/staff layout', () => {
  it.each([
    '/help/staff',
    '/help/staff/testwort-vocabularies',
    '/help/staff/testwort-a/testwort-b',
  ])('draws %s inside the Keepers context row, with Staff Help current in its nav', async (at) => {
    pathname.mockReturnValue(at);

    render(await StaffHelpLayout({ children: <p>The page itself</p> }));

    const lead = screen
      .getAllByRole('link', { name: 'Keepers' })
      .find((link) => !nav().contains(link));
    expect(lead).toHaveAttribute('href', '/keepers');
    const staffHelp = within(nav()).getByRole('link', { name: 'Staff Help' });
    expect(staffHelp).toHaveAttribute('href', '/help/staff');
    expect(staffHelp).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('The page itself')).toBeInTheDocument();
  });

  it('renders nothing when the guard refuses', async () => {
    pathname.mockReturnValue('/help/staff');
    requireCuratorSession.mockRejectedValue(new Error('forbidden'));

    await expect(
      Promise.resolve().then(() => StaffHelpLayout({ children: <p>The page itself</p> })),
    ).rejects.toThrow('forbidden');
  });
});
