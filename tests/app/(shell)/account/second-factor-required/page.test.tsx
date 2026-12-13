import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasPassword, requireSession } from '../../../../support/request-session';

// `/account/second-factor-required`, where a held-back Keeper or Curator is sent to add a second step. The gate itself is
// proved against Postgres in tests/db/staff-second-factor.test.ts; here only what the page offers each account.

vi.mock('next/navigation', async () => ({
  ...(await import('../../../../support/next-navigation')),
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  usePathname: () => '/account/second-factor-required',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/request-session', () => import('../../../../support/request-session'));

const { default: SecondFactorRequiredPage } =
  await import('@/app/(shell)/account/second-factor-required/page');

const visit = async () => render(await SecondFactorRequiredPage());

beforeEach(() => {
  requireSession.mockResolvedValue({ userId: 'u', role: 'user', awaitingSecondFactor: 'admin' });
  hasPassword.mockResolvedValue(true);
});

afterEach(cleanup);

describe('/account/second-factor-required', () => {
  it('sends an account that is not held back to the home page', async () => {
    requireSession.mockResolvedValue({ userId: 'u', role: 'user' });
    await expect(SecondFactorRequiredPage()).rejects.toThrow('redirect:/');
  });

  it('offers an account with a password two-factor first and a passkey second', async () => {
    await visit();
    expect(screen.getByRole('link', { name: 'Set Up Two-Factor' })).toHaveAttribute(
      'href',
      '/account/sign-in#two-factor',
    );
    expect(screen.getByRole('link', { name: 'Set Up A Passkey' })).toHaveAttribute(
      'href',
      '/account/sign-in#passkeys',
    );
  });

  it('offers an account with no password a passkey first and a password second, and says why', async () => {
    hasPassword.mockResolvedValue(false);
    await visit();
    expect(screen.getByRole('link', { name: 'Set Up A Passkey' })).toHaveAttribute(
      'href',
      '/account/sign-in#passkeys',
    );
    expect(screen.getByRole('link', { name: 'Set A Password' })).toHaveAttribute(
      'href',
      '/account/sign-in',
    );
    expect(screen.queryByRole('link', { name: 'Set Up Two-Factor' })).not.toBeInTheDocument();
    expect(screen.getByText(/has no password/)).toBeInTheDocument();
  });

  it('leads back to the home page with a link above the heading, not a button among the actions', async () => {
    await visit();
    const back = screen.getByRole('link', { name: /Back to the home page/ });
    expect(back).toHaveAttribute('href', '/');
    expect(back.compareDocumentPosition(screen.getByRole('heading', { level: 1 }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(screen.getAllByRole('link', { name: /Back/ })).toHaveLength(1);
  });
});
