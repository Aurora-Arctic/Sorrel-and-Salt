import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { recreateE2eDatabase, withE2eSql } from './database';
import { signInAgainAs, signInAs } from './session';
import { seedCoven } from './stories/coven-ingredients';

// An autosaving form's copy in localStorage (src/lib/autosave/mirror.ts) is unsaved text; on a shared browser it must not outlast the
// session that typed it.

test.beforeAll(async () => {
  await recreateE2eDatabase();
});

const autosaveKeys = (page: Page) =>
  page.evaluate(() =>
    Object.keys(window.localStorage).filter((key) => key.startsWith('autosave:')),
  );

test('Sign Out removes every autosaved form copy from the browser', async ({ page }) => {
  const coven = await seedCoven(page, 'Fixture Coven sign-out-autosave', 'sign-out-autosave.test', {
    A: 'owner',
    B: 'member',
  });
  await signInAgainAs(page, coven.users.B);
  await page.goto(`/coven/${coven.slug}/grimoire`);
  await page.getByRole('link', { name: 'New Spell' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Title' }).fill('Fixture Working');
  // A second copy, of another person's form on this browser, so "every" key is asked of more than the one just typed.
  await page.evaluate(
    (key) =>
      window.localStorage.setItem(
        key,
        JSON.stringify({ value: { name: 'Testwort' }, at: new Date().toISOString() }),
      ),
    `autosave:ingredient:new:${coven.users.A}`,
  );

  // Left unsaved: a full load of another page keeps the copy, as a closed tab would.
  await page.goto(`/coven/${coven.slug}`);
  // The precondition: the typed spell's copy and the planted one are both stored before Sign Out.
  expect(await autosaveKeys(page)).toEqual(
    expect.arrayContaining([
      `autosave:spell:new:${coven.users.B}`,
      `autosave:ingredient:new:${coven.users.A}`,
    ]),
  );

  const banner = page.getByRole('banner');
  await banner.getByRole('button', { name: 'Fixture B' }).click();
  await banner.getByRole('button', { name: 'Sign Out', exact: true }).click();
  await expect(banner.getByRole('button', { name: 'Fixture B' })).toHaveCount(0);

  expect(await autosaveKeys(page)).toEqual([]);
});

test('Sign In Again removes every autosaved form copy from the browser', async ({ page }) => {
  // Two sign-in methods and a session older than Better Auth's day-long freshAge: the state that offers Sign In Again.
  const { userId } = await signInAs(page, 'sign-in-again@sign-out-autosave.test', [
    'discord',
    'google',
  ]);
  await withE2eSql(async (sql) => {
    await sql`update sessions set created_at = now() - interval '2 days' where user_id = ${userId}`;
  });
  await page.goto('/account/sign-in');
  await page.evaluate(
    (key) =>
      window.localStorage.setItem(
        key,
        JSON.stringify({ value: { name: 'Testwort' }, at: new Date().toISOString() }),
      ),
    `autosave:ingredient:new:${userId}`,
  );
  // The precondition: the copy is stored before the click.
  expect(await autosaveKeys(page)).toEqual([`autosave:ingredient:new:${userId}`]);

  await page.getByRole('button', { name: 'Sign In Again' }).click();
  await expect(page).toHaveURL(`/sign-in?next=${encodeURIComponent('/account/sign-in')}`);

  expect(await autosaveKeys(page)).toEqual([]);
});
