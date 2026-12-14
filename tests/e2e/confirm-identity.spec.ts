import { randomUUID } from 'node:crypto';
import { expect } from './fixtures';
import { recreateE2eDatabase, withE2eSql } from './database';
import { wsEndpoint } from './slots';
import { PASSWORD, ageSessions, field } from './session';
import { signInWithPasskey, test } from './stories/passkeys-setup';

// Setting a first password on the account page: a session over a day old is asked to confirm it's the member, on the
// page, by one of the account's own ways in (MB.310). Passkeys need Chromium's virtual authenticator at the slot
// server's localhost address (stories/passkeys-setup.ts).

test.use({
  connectOptions: wsEndpoint ? { wsEndpoint, exposeNetwork: '<loopback>' } : undefined,
});

// The virtual authenticator is a CDP domain, which Chromium alone speaks.
test.skip(({ browserName }) => browserName !== 'chromium', 'needs CDP');

test.beforeAll(async () => {
  await recreateE2eDatabase();
});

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

  test('on a page loaded fresh whose session then ages past a day, Set Password opens the check, and a passkey passes it and sets the password', async ({
    page,
  }) => {
    const { userId } = await signInWithPasskey(page, `aged-${randomUUID()}@confirm-identity.test`);
    await page.getByRole('button', { name: 'Sign In with a Passkey' }).click();
    await expect(page).toHaveURL(/\/coven$/);
    expect(await passwordRows(userId)).toHaveLength(0);
    expect(await sessionAges(userId)).toEqual([{ over_a_day: false, under_ten_minutes: true }]);

    await page.goto('/account/sign-in');
    const section = page.getByRole('region', { name: 'Password' });
    await expect(section.getByRole('button', { name: 'Set Password' })).toBeVisible();
    // Aged after the page drew, with no reload: what the page read at load is now out of date.
    await ageSessions(userId);
    expect(await sessionAges(userId)).toEqual([{ over_a_day: true, under_ten_minutes: false }]);

    await field(section, 'New Password').fill(PASSWORD);
    await section.getByRole('button', { name: 'Set Password' }).click();

    const check = page.getByRole('dialog', { name: "Confirm It's You" });
    await expect(check).toBeVisible();
    await expect(section.getByRole('alert')).toHaveCount(0);
    expect(await passwordRows(userId)).toHaveLength(0);

    await check.getByRole('button', { name: 'Use a Passkey' }).click();

    await expect(check).toBeHidden();
    await expect(section.getByRole('status')).toBeVisible();
    await expect(field(section, 'Current Password')).toBeVisible();
    const [row] = await passwordRows(userId);
    expect(row.password).toBeTruthy();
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
