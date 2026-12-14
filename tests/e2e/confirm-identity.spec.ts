import { randomUUID } from 'node:crypto';
import { expect } from './fixtures';
import { recreateE2eDatabase, withE2eSql } from './database';
import { wsEndpoint } from './slots';
import { PASSWORD, field } from './session';
import { signInWithPasskey, test } from './stories/passkeys-setup';

// The account page's changes that need a recent sign-in: on a session over a day old, each asks the member to confirm
// it's them, on the page, by one of the account's own ways in. Passkeys need Chromium's virtual authenticator at the slot
// server's localhost address (stories/passkeys-setup.ts).

test.use({
  connectOptions: wsEndpoint ? { wsEndpoint, exposeNetwork: '<loopback>' } : undefined,
});

// The virtual authenticator is a CDP domain, which Chromium alone speaks.
test.skip(({ browserName }) => browserName !== 'chromium', 'needs CDP');

test.beforeAll(async () => {
  await recreateE2eDatabase();
});

const passkeyCount = async (userId: string) => {
  const [{ count }] = await withE2eSql(
    (sql) => sql<{ count: number }[]>`
      select count(*)::int as count from passkeys where user_id = ${userId}`,
  );
  return count;
};

const passwordRows = (userId: string) =>
  withE2eSql(
    (sql) => sql`
      select password from accounts where user_id = ${userId} and provider_id = 'credential'`,
  );

// Better Auth writes `created_at` as UTC wall time into a column without a zone, so ages are measured against UTC.
const sessionAges = (userId: string) =>
  withE2eSql(
    (sql) => sql<{ over_a_day: boolean; under_ten_minutes: boolean }[]>`
      select created_at < (now() at time zone 'utc') - interval '1 day' as over_a_day,
             created_at > (now() at time zone 'utc') - interval '10 minutes' as under_ten_minutes
      from sessions where user_id = ${userId}`,
  );

test.describe('setting a first password', () => {
  test('on a session over a day old, Set Password opens the check, and a passkey passes it and sets the password', async ({
    page,
  }) => {
    const { userId } = await signInWithPasskey(page, `stale-${randomUUID()}@confirm-identity.test`);
    await page.getByRole('button', { name: 'Sign In with a Passkey' }).click();
    await expect(page).toHaveURL(/\/coven$/);

    // Preconditions: the account holds no password, and its one session is aged past Better Auth's `freshAge`.
    expect(await passwordRows(userId)).toHaveLength(0);
    await withE2eSql(
      (sql) =>
        sql`update sessions set created_at = created_at - interval '3 days' where user_id = ${userId}`,
    );
    expect(await sessionAges(userId)).toEqual([{ over_a_day: true, under_ten_minutes: false }]);

    await page.goto('/account/sign-in');
    const section = page.getByRole('region', { name: 'Password' });
    await field(section, 'New Password').fill(PASSWORD);
    await section.getByRole('button', { name: 'Set Password' }).click();

    const check = page.getByRole('dialog', { name: "Confirm It's You" });
    await expect(check).toBeVisible();
    await expect(section.getByRole('alert')).toHaveCount(0);
    // Only this account's ways in: its passkey, and no provider it never linked or password it does not hold.
    await expect(check.getByRole('button', { name: 'Use a Passkey' })).toBeVisible();
    await expect(check.getByRole('button', { name: /^Continue with/ })).toHaveCount(0);
    await expect(field(check, 'Password')).toHaveCount(0);
    expect(await passwordRows(userId)).toHaveLength(0);

    await check.getByRole('button', { name: 'Use a Passkey' }).click();

    // No second press of Set Password: the passed check carries the action on.
    await expect(check).toBeHidden();
    await expect(section.getByRole('status')).toBeVisible();
    await expect(field(section, 'Current Password')).toBeVisible();
    const [row] = await passwordRows(userId);
    expect(row.password).toBeTruthy();
    // The check made a fresh session beside the old one.
    expect(await sessionAges(userId)).toContainEqual({
      over_a_day: false,
      under_ten_minutes: true,
    });
  });

  test('on a session under a day old, Set Password sets the password with no check', async ({
    page,
  }) => {
    // Signed in by a passkey too: this file's server is at localhost, which signInAs's cookie host may not be.
    const { userId } = await signInWithPasskey(page, `fresh-${randomUUID()}@confirm-identity.test`);
    await page.getByRole('button', { name: 'Sign In with a Passkey' }).click();
    await expect(page).toHaveURL(/\/coven$/);
    expect(await passwordRows(userId)).toHaveLength(0);
    expect(await sessionAges(userId)).toEqual([{ over_a_day: false, under_ten_minutes: true }]);

    await page.goto('/account/sign-in');
    const section = page.getByRole('region', { name: 'Password' });
    await field(section, 'New Password').fill(PASSWORD);
    await section.getByRole('button', { name: 'Set Password' }).click();

    await expect(section.getByRole('status')).toBeVisible();
    await expect(page.getByRole('dialog', { name: "Confirm It's You" })).toHaveCount(0);
    const [row] = await passwordRows(userId);
    expect(row.password).toBeTruthy();
  });
});

test.describe('adding a passkey', () => {
  // Regression: on a session over a day old, Add a Passkey failed without saying why.
  test('on a session over a day old, Add a Passkey opens the check, and a passkey passes it and adds the new one', async ({
    page,
  }) => {
    const { userId, authenticator } = await signInWithPasskey(
      page,
      `stale-add-${randomUUID()}@confirm-identity.test`,
    );
    await page.getByRole('button', { name: 'Sign In with a Passkey' }).click();
    await expect(page).toHaveURL(/\/coven$/);
    // A registration refuses a device already holding one of the account's keys, and the check needs that key to
    // pass, so the device forgets it only once the add asks the server for its options.
    await page.route('**/api/auth/passkey/generate-register-options*', async (route) => {
      await authenticator.cdp.send('WebAuthn.clearCredentials', {
        authenticatorId: authenticator.id,
      });
      await route.fallback();
    });

    // Preconditions: the account holds one passkey, and its one session is aged past Better Auth's `freshAge`.
    expect(await passkeyCount(userId)).toBe(1);
    await withE2eSql(
      (sql) =>
        sql`update sessions set created_at = created_at - interval '3 days' where user_id = ${userId}`,
    );
    expect(await sessionAges(userId)).toEqual([{ over_a_day: true, under_ten_minutes: false }]);

    await page.goto('/account/sign-in');
    const section = page.getByRole('region', { name: 'Passkeys' });
    const list = section.getByRole('list', { name: 'Passkeys' });
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await section.getByRole('button', { name: 'Add a Passkey' }).click();

    const check = page.getByRole('dialog', { name: "Confirm It's You" });
    await expect(check).toBeVisible();
    await expect(section.getByRole('alert')).toHaveCount(0);
    expect(await passkeyCount(userId)).toBe(1);

    await check.getByRole('button', { name: 'Use a Passkey' }).click();

    // No second press of Add: the passed check carries the add on.
    await expect(check).toBeHidden();
    await expect(list.getByRole('listitem')).toHaveCount(2);
    await expect(section.getByRole('alert')).toHaveCount(0);
    expect(await passkeyCount(userId)).toBe(2);
    expect(await sessionAges(userId)).toContainEqual({
      over_a_day: false,
      under_ten_minutes: true,
    });
  });
});
