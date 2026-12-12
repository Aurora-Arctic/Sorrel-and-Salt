import { randomUUID } from 'node:crypto';
import { test, expect } from './fixtures';
import { recreateE2eDatabase, withE2eSql } from './database';
import { signInAs } from './session';

// The support assignee picker searches the keepers and curators as a keeper types, so one past the first matches is
// still found and assigned, a paused one is not offered, and an assigned request shows its assignee on opening.
// @story-90 walks the assignment itself; this proves the search behind it.

test.beforeAll(async () => {
  await recreateE2eDatabase();
});

// More curators than any first page of matches holds, all sorted before the ones the test looks for.
const CROWD = 60;

test('a keeper finds by name and assigns a curator past the first matches, and the assigned request shows them', async ({
  page,
  browser,
}) => {
  const senderPage = await (await browser.newContext()).newPage();
  const { userId: senderId } = await signInAs(senderPage, 'sender@assignee-search.test');
  const { userId: keeperId } = await signInAs(
    page,
    'keeper@assignee-search.test',
    ['discord'],
    'admin',
  );

  const zinnia = randomUUID();
  const yarrow = randomUUID();
  const paused = randomUUID();
  const waiting = randomUUID();
  const inHand = randomUUID();

  await withE2eSql(async (sql) => {
    await sql.begin(async (tx) => {
      // The privilege trigger refuses an undeclared curator; this is the route a `psql` fix declares.
      await tx`select set_config('app.privilege_route', 'manual', true)`;
      for (let index = 0; index < CROWD; index += 1) {
        const id = randomUUID();
        await tx`
          insert into users (id, name, email, email_verified, role, can_create_workspace, created_by, updated_by)
          values (${id}, ${`Assignable Testwort ${String(index).padStart(2, '0')}`},
                  ${`assignable-${index}@assignee-search.test`}, true, 'curator', true, ${id}, ${id})
        `;
      }
      for (const [id, name] of [
        [zinnia, 'Zinnia Farwort'],
        [yarrow, 'Yarrow Farwort'],
        [paused, 'Paused Farwort'],
      ] as const) {
        await tx`
          insert into users (id, name, email, email_verified, role, can_create_workspace, created_by, updated_by)
          values (${id}, ${name}, ${`${id}@assignee-search.test`}, true, 'curator', true, ${id}, ${id})
        `;
      }
    });
    await sql`
      insert into user_access_pauses (user_id, until, note, created_by, updated_by)
      values (${paused}, null, 'Fixture pause note', ${keeperId}, ${keeperId})
    `;
    for (const [id, subject, assignee] of [
      [waiting, 'Waiting For A Hand', null],
      [inHand, 'Already In Hand', yarrow],
    ] as const) {
      await sql`
        insert into support_requests (id, about, subject, message, path, assigned_to, created_by, updated_by)
        values (${id}, 'question', ${subject}, 'A question.', '', ${assignee}, ${senderId}, ${senderId})
      `;
    }

    await test.step('a request that has an assignee shows them when it opens', async () => {
      await page.goto(`/keepers/support?request=${inHand}`);
      const dialog = page.getByRole('dialog', { name: 'Already In Hand' });
      await expect(dialog.getByRole('combobox', { name: 'Assignee' })).toHaveValue(
        'Yarrow Farwort',
      );
    });

    await test.step('the keeper types a name and assigns a curator past the first matches', async () => {
      await page.goto(`/keepers/support?request=${waiting}`);
      const dialog = page.getByRole('dialog', { name: 'Waiting For A Hand' });
      const assignee = dialog.getByRole('combobox', { name: 'Assignee' });
      const choices = page.getByRole('listbox', { name: 'Assignee choices' });
      await expect(assignee).toHaveValue('');

      await assignee.click();
      // The precondition: before anything is typed, the first matches are offered and the curator is not among them.
      await expect(choices.getByRole('option', { name: /^Assignable Testwort 00/ })).toBeVisible();
      await expect(choices.getByRole('option', { name: /^Zinnia Farwort/ })).toHaveCount(0);

      await assignee.fill('Farwort');
      await expect(choices.getByRole('option', { name: /^Zinnia Farwort/ })).toBeVisible();
      await expect(choices.getByRole('option', { name: /^Yarrow Farwort/ })).toBeVisible();
      // A curator whose site access is paused matches the text and is not offered.
      await expect(choices.getByRole('option', { name: /^Paused Farwort/ })).toHaveCount(0);
      await expect(choices.getByRole('option', { name: /^Assignable Testwort/ })).toHaveCount(0);

      await choices.getByRole('option', { name: /^Zinnia Farwort/ }).click();
      await expect(
        dialog.getByRole('status').filter({ hasText: /Request assigned\./ }),
      ).toHaveCount(1);
      await expect
        .poll(async () => {
          const [row] = await sql`select assigned_to from support_requests where id = ${waiting}`;
          return row?.assigned_to;
        })
        .toBe(zinnia);
    });

    await test.step('the request shows its new assignee when it opens again', async () => {
      await page.reload();
      const dialog = page.getByRole('dialog', { name: 'Waiting For A Hand' });
      await expect(dialog.getByRole('combobox', { name: 'Assignee' })).toHaveValue(
        'Zinnia Farwort',
      );
    });
  });
});
