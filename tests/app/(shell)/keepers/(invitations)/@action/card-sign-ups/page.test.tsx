import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireAdminSession } from '../../../../../../support/request-session';

// The card sign-ups page's action slot: Download CSV, which is disabled while the list it would download is empty.

vi.mock('@/lib/request-session', () => import('../../../../../../support/request-session'));
const countCardArrivals = vi.fn();
vi.mock('@/modules/identity', () => ({ countCardArrivals }));

const { default: ArrivalsAction } =
  await import('@/app/(shell)/keepers/(invitations)/@action/card-sign-ups/page');

const ADMIN = { userId: '6f1c2d4e-9b8a-4c3d-8e7f-0a1b2c3d4e5f', role: 'admin' } as const;

const action = async (searchParams: Record<string, string> = {}) =>
  render(await ArrivalsAction({ searchParams: Promise.resolve(searchParams) }));

beforeEach(() => {
  requireAdminSession.mockReset().mockResolvedValue(ADMIN);
  countCardArrivals.mockReset();
});

describe('/keepers/card-sign-ups, Download CSV', () => {
  it('is disabled while no one has accepted a card', async () => {
    countCardArrivals.mockResolvedValue({ totalCount: 0, countBefore: 0 });

    await action();

    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeDisabled();
  });

  // Why the empty list's button could have been enabled: the same slot enables it once there is a row.
  it('is enabled once there is a sign-up to download', async () => {
    countCardArrivals.mockResolvedValue({ totalCount: 2, countBefore: 0 });

    await action();

    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeEnabled();
  });

  it('counts the rows the address filters to, as the guard’s session', async () => {
    countCardArrivals.mockResolvedValue({ totalCount: 0, countBefore: 0 });

    await action({ query: 'testwort' });

    expect(countCardArrivals).toHaveBeenCalledWith(
      ADMIN,
      expect.objectContaining({ query: 'testwort' }),
      undefined,
    );
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeDisabled();
  });
});
