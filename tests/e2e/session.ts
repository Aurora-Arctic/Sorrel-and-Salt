import { randomBytes, randomUUID } from 'node:crypto';
import type { Browser, Locator, Page } from '@playwright/test';
import type { UserRole } from '@/lib/session';
import { agreedInForceSql } from '../support/db/agreement-in-force';
import { withE2eSql } from './database';
import { SESSION_COOKIE, signed } from './session-cookie';
import { browserUrl } from './slots';

// A signed-in browser without a provider round trip, which CI cannot make: the rows a Discord sign-in
// would leave go straight to this worker's slot database, with a session cookie signed by the build's
// secret (claude-docs/testing/e2e.md, "E2E — Playwright").

/**
 * The address every e2e server gets as ADMIN_BOOTSTRAP_EMAIL, on the reserved `.invalid` domain: set by
 * playwright.config.ts, not `.env.local`, so a spec signs in as the primary keeper the same way everywhere.
 */
export const PRIMARY_ADMIN_EMAIL = 'placeholder@admin-bootstrap.invalid';

/**
 * Gives `page` the session cookie, in the context's jar so a followed redirect keeps it and every engine sends it. The
 * e2e servers name it without `__Secure-` (tests/e2e/servers.ts), since no browser sends a `Secure` cookie to a
 * plain-http origin. Cookies ignore ports, so the host alone serves any slot.
 */
async function holdSession(page: Page, value: string): Promise<void> {
  await page.context().addCookies([
    {
      name: SESSION_COOKIE,
      value,
      domain: new URL(browserUrl(0)).hostname,
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
}

/** The user is verified and has agreed to the terms in force unless `emailVerified` or `termsAgreed` says otherwise. */
export async function signInAs(
  page: Page,
  email: string,
  providers: readonly string[] = ['discord'],
  role: UserRole = 'user',
  {
    emailVerified = true,
    termsAgreed = true,
    database,
  }: { emailVerified?: boolean; termsAgreed?: boolean; database?: string } = {},
): Promise<{ userId: string }> {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret)
    throw new Error('BETTER_AUTH_SECRET must be set for the runner and the server alike');

  const userId = randomUUID();
  const token = randomBytes(24).toString('base64url');
  await withE2eSql(async (sql) => {
    await sql.begin(async (tx) => {
      // Made by hand, so it declares the route a `psql` fix declares: the
      // privilege trigger refuses an undeclared change to `role` or
      // `can_create_workspace` (claude-docs/db/write-path.md, "app.current_user_id, published per transaction").
      await tx`select set_config('app.privilege_route', 'manual', true)`;
      // Stamped as its own creator, as the sign-up hook stamps one. A curator or a keeper holds the
      // creation flag, as the users CHECK asks, and two-factor, so the gate passes it. An agreed account holds the terms, disclaimer and code of ethics versions
      // published in this database now, as the gate reads them.
      await tx`
        insert into users (id, name, email, email_verified, role, can_create_workspace, two_factor_enabled,
          agreed_terms_version, agreed_disclaimer_version, agreed_ethics_version, terms_accepted_at, created_by, updated_by)
        values (${userId}, 'Fixture Person', ${email}, ${emailVerified}, ${role}, ${role !== 'user'}, ${role !== 'user'},
          ${termsAgreed ? agreedInForceSql(tx) : tx`null, null, null`}, ${termsAgreed ? new Date() : null}, ${userId}, ${userId})
      `;
      for (const [index, providerId] of providers.entries()) {
        await tx`
          insert into accounts (account_id, provider_id, user_id, updated_at)
          values (${`${providerId}-${index}-${userId}`}, ${providerId}, ${userId}, now())
        `;
      }
      await tx`
        insert into sessions (token, user_id, expires_at, updated_at)
        values (${token}, ${userId}, now() + interval '1 day', now())
      `;
    });
  }, database);

  await holdSession(page, signed(token, secret));
  return { userId };
}

/** Turns two-factor on or off outright: a staff account without it meets the second-step gate on the way in. */
export const setTwoFactor = (userId: string, on: boolean) =>
  withE2eSql((sql) => sql`update users set two_factor_enabled = ${on} where id = ${userId}`);

/** Ages every session of `userId` past Better Auth's day-long `freshAge`, the state that asks for the Confirm It's You check. */
export const ageSessions = (userId: string) =>
  withE2eSql(
    (sql) =>
      sql`update sessions set created_at = now() - interval '2 days' where user_id = ${userId}`,
  );

/** Signs a keeper in on a throwaway page and returns the id, so a spec can own rows as them without holding their session. */
export async function signInKeeperOnSidePage(
  browser: Browser,
  baseURL: string | undefined,
  email: string,
): Promise<string> {
  const page = await browser.newPage({ baseURL });
  try {
    return (await signInAs(page, email, ['discord'], 'admin')).userId;
  } finally {
    await page.close();
  }
}

export async function signInAgainAs(
  page: Page,
  userId: string,
  { database }: { database?: string } = {},
): Promise<void> {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret)
    throw new Error('BETTER_AUTH_SECRET must be set for the runner and the server alike');

  const token = randomBytes(24).toString('base64url');
  await withE2eSql(async (sql) => {
    await sql`
      insert into sessions (token, user_id, expires_at, updated_at)
      values (${token}, ${userId}, now() + interval '1 day', now())
    `;
  }, database);

  await holdSession(page, signed(token, secret));
}

/** A password that passes the policy and is in no breach list, for specs that sign in with one. */
export const PASSWORD = 'lantern moss under the north window';

/** An input found by the start of its label, inside the page or the region given. */
export const field = (scope: Page | Locator, label: string): Locator =>
  scope.getByLabel(new RegExp(`^${label}`));
