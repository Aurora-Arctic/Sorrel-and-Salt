import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import { recreateE2eDatabase } from './database';
import { signInAgainAs } from './session';
import {
  insertSpell,
  insertStep,
  insertWorking,
  compendiumVariant,
  localIngredient,
  seedCoven,
  withSql,
} from './stories/coven-ingredients';

test.beforeAll(async () => {
  await recreateE2eDatabase();
});

test('a viewer prints a one-page recipe with the summary beside the steps and no controls', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'page.pdf() is headless Chromium only');
  const coven = await seedCoven(page, 'Fixture Coven Print', 'spell-print.test', {
    A: 'owner',
    C: 'viewer',
  });
  const { A, C } = coven.users;
  const spellId = await withSql(async (sql) => {
    // Two compendium entries share the label Cat's Claw: a formal name tells them apart on paper.
    const first = await compendiumVariant(sql, "Cat's Claw", 'Bark', 'Uncaria tomentosa');
    const second = await compendiumVariant(sql, "Cat's Claw", 'Leaf', 'Dolichandra unguis-cati');
    const id = await insertSpell(sql, coven.id, 'Fixture Working', 'workspace', A, 'complete');
    await insertStep(sql, id, first, { quantity: 2, unit: 'g', position: 0 }, A);
    await insertStep(sql, id, second, { quantity: 3, unit: 'ml', position: 1 }, A);
    return id;
  });
  await signInAgainAs(page, C);
  await page.goto(`/coven/${coven.slug}/grimoire/${spellId}`);

  await expect(page.getByRole('button', { name: /^More for/ })).toHaveCount(0);
  const print = page.getByRole('button', { name: 'Print Fixture Working' });
  await expect(print).toBeVisible();
  await print.focus();
  await expect(print).toBeFocused();
  await page.evaluate(() => {
    (window as unknown as { printed: number }).printed = 0;
    window.print = () => {
      (window as unknown as { printed: number }).printed += 1;
    };
  });
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);

  await page.emulateMedia({ media: 'print' });
  await expect(print).toBeHidden();
  await expect(page.getByRole('banner')).toBeHidden();
  await expect(page.getByRole('link', { name: /Back to Grimoire/ })).toBeHidden();
  const summary = page.getByRole('list', { name: 'Ingredients' });
  await expect(summary).toBeVisible();
  await expect(summary.getByRole('listitem')).toHaveText([
    /2 g\s+Cat's Claw \(Bark\)\s+\(Uncaria tomentosa\)/,
    /3 ml\s+Cat's Claw \(Leaf\)\s+\(Dolichandra unguis-cati\)/,
  ]);
  const left = await Promise.all([
    summary.evaluate((el) => el.getBoundingClientRect().right),
    page.getByRole('list', { name: 'Steps' }).evaluate((el) => el.getBoundingClientRect().left),
  ]);
  expect(left[0]).toBeLessThanOrEqual(left[1]);

  const pdf = (await page.pdf()).toString('latin1');
  expect(pdf.match(/\/Type\s*\/Page[^s]/g)).toHaveLength(1);
});

test('the printed recipe names the coven with no line under it, leads with the intent and categories, sets the facts across the top over the Ingredients beside the steps and leaves out Workings', async ({
  page,
}) => {
  const coven = await seedCoven(page, 'Fixture Coven Layout', 'spell-print-layout.test', {
    A: 'owner',
  });
  const { A } = coven.users;
  const spellId = await withSql(async (sql) => {
    const held = await compendiumVariant(sql, "Cat's Claw", 'Bark', 'Uncaria tomentosa');
    const id = await insertSpell(sql, coven.id, 'Fixture Layout', 'workspace', A, 'complete');
    await sql`update spells set intent = 'To draw a steady hand', jar_description = '4 oz jar', seal_wax_color = 'Black' where id = ${id}`;
    await sql`
      insert into spell_categories (spell_id, category_id, created_by, updated_by)
      select ${id}, id, ${A}, ${A} from categories where deleted_at is null limit 1`;
    await insertStep(sql, id, held, { quantity: 2, unit: 'g', position: 0 }, A);
    const second = await compendiumVariant(sql, 'Rosemary', 'Herb');
    await insertStep(sql, id, second, { quantity: 125, unit: 'ml', position: 1 }, A);
    const third = await compendiumVariant(sql, 'Selenite', 'Crystal');
    const bare = await insertStep(sql, id, third, { quantity: 1, unit: 'g', position: 2 }, A);
    await sql`update spell_steps set quantity = null, unit = null where id = ${bare}`;
    await insertWorking(sql, id, A, { workedOn: '2026-03-04', note: 'Worked under a waxing moon' });
    return id;
  });
  await signInAgainAs(page, A);
  await page.goto(`/coven/${coven.slug}/grimoire/${spellId}`);

  // On screen the section is there, so its absence in print is the print rules' doing.
  const workings = page.getByRole('heading', { name: 'Workings' });
  const edited = page.locator('.last-edit');
  await expect(workings).toBeVisible();
  await expect(edited).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(workings).toBeHidden();
  await expect(edited).toBeHidden();
  await expect(page.getByText('Worked under a waxing moon')).toBeHidden();

  const row = page.getByRole('region', { name: 'Context' });
  const selector = row.getByRole('combobox', { name: 'Coven' });
  await expect(selector).toBeVisible();
  await expect(selector).toContainText('Fixture Coven Layout');
  const edges = await selector.evaluate((el) => {
    const style = getComputedStyle(el);
    const rowStyle = getComputedStyle(el.closest('section')!);
    return {
      box: parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth),
      rule: parseFloat(rowStyle.borderBottomWidth),
    };
  });
  expect(edges.box).toBe(0);
  expect(edges.rule).toBe(0);
  const lineUnder = await row.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      shadow: style.boxShadow,
      image: style.backgroundImage,
      after: getComputedStyle(el, '::after').content,
    };
  });
  expect(lineUnder.shadow).toBe('none');
  expect(lineUnder.image).toBe('none');
  expect(['none', 'normal']).toContain(lineUnder.after);

  const box = (locator: Locator) => locator.evaluate((el) => el.getBoundingClientRect().toJSON());
  const intent = await box(page.getByText('To draw a steady hand'));
  const categories = await box(page.getByRole('list', { name: 'Categories' }));
  const facts = await box(page.getByText('Seal Wax'));
  const heading = await box(page.getByRole('heading', { name: 'Ingredients' }));
  const ingredients = await box(page.getByRole('list', { name: 'Ingredients' }));
  const steps = await box(page.getByRole('list', { name: 'Steps' }));
  expect(intent.top).toBeLessThan(categories.top);
  expect(categories.bottom).toBeLessThanOrEqual(facts.top);
  expect(facts.bottom).toBeLessThanOrEqual(heading.top);
  expect(facts.bottom).toBeLessThanOrEqual(steps.top);

  expect(ingredients.right).toBeLessThanOrEqual(steps.left);
  expect(Math.min(ingredients.bottom, steps.bottom)).toBeGreaterThan(
    Math.max(heading.top, steps.top),
  );

  const instructions = await box(page.getByRole('heading', { name: 'Steps', exact: true }));
  expect(Math.abs(heading.top - instructions.top)).toBeLessThanOrEqual(1);
  const firstStep = await box(
    page.getByRole('list', { name: 'Steps' }).getByRole('listitem').first(),
  );
  expect(instructions.bottom).toBeLessThanOrEqual(firstStep.top);

  const columns = await page.evaluate(() => {
    const lines = [...document.querySelectorAll('.spell-recipe__summary ul > li')];
    return lines.map((li) => {
      const [need, name] = [li.children[0]!, li.children[1]!];
      return {
        needLeft: need.getBoundingClientRect().left,
        needRight: need.getBoundingClientRect().right,
        needText: need.textContent,
        nameLeft: name.getBoundingClientRect().left,
      };
    });
  });
  expect(columns).toHaveLength(3);
  expect(columns.filter((c) => c.needText).length).toBe(2);
  const starts = columns.filter((c) => c.needText).map((c) => c.needLeft);
  expect(Math.abs(starts[0]! - starts[1]!)).toBeLessThanOrEqual(1);
  const amounts = columns.filter((c) => c.needText).map((c) => c.needRight);
  const lefts = columns.map((c) => c.nameLeft);
  expect(Math.max(...lefts) - Math.min(...lefts)).toBeLessThanOrEqual(1);
  expect(Math.min(...lefts)).toBeGreaterThan(Math.max(...amounts));

  const indent = await page.evaluate(() => {
    const heading = [...document.querySelectorAll('h2')].find(
      (h) => h.textContent === 'Ingredients',
    )!;
    const line = heading.parentElement!.querySelector('li')!;
    return line.getBoundingClientRect().left - heading.getBoundingClientRect().left;
  });
  expect(Math.abs(indent)).toBeLessThanOrEqual(1);
});

test('the printed recipe is an A4 sheet on white with no drawings, its note ruled the width of the facts and a step note at the body size', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'page.pdf() is headless Chromium only');
  const coven = await seedCoven(page, 'Fixture Coven Sheet', 'spell-print-sheet.test', {
    A: 'owner',
  });
  const { A } = coven.users;
  const spellId = await withSql(async (sql) => {
    const held = await compendiumVariant(sql, 'Rosemary', 'Herb');
    const id = await insertSpell(sql, coven.id, 'Fixture Sheet', 'workspace', A, 'complete');
    await sql`update spells set jar_description = '4 oz jar', note = 'Keep it by the hearth' where id = ${id}`;
    const step = await insertStep(sql, id, held, { quantity: 2, unit: 'g', position: 0 }, A);
    await sql`update spell_steps set body = 'Crumble it over the salt' where id = ${step}`;
    return id;
  });
  await signInAgainAs(page, A);

  // Another page prints on Letter (Chromium's default), so the A4 below is the recipe's own.
  const mediaBox = async () => {
    const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    const [, width, height] = pdf.match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/)!;
    return { width: Number(width), height: Number(height) };
  };
  await page.goto(`/coven/${coven.slug}/grimoire`);
  await page.emulateMedia({ media: 'print' });
  const other = await mediaBox();
  expect(Math.abs(other.width - 612)).toBeLessThanOrEqual(2);
  expect(Math.abs(other.height - 792)).toBeLessThanOrEqual(2);
  await page.emulateMedia({ media: 'screen' });

  await page.goto(`/coven/${coven.slug}/grimoire/${spellId}`);
  await expect(page.getByText('Keep it by the hearth')).toBeVisible();

  // On screen the drawings are drawn and the page has its ground, so their absence in print is the print rules' doing.
  const drawings = () =>
    page
      .locator('.backdrop')
      .evaluateAll((els) => els.filter((el) => getComputedStyle(el).display !== 'none').length);
  const grounds = () =>
    page.evaluate(() => [
      getComputedStyle(document.documentElement).backgroundColor,
      getComputedStyle(document.body).backgroundColor,
    ]);
  const clear = 'rgba(0, 0, 0, 0)';
  expect(await drawings()).toBeGreaterThan(0);
  expect((await grounds())[1]).not.toBe(clear);

  await page.emulateMedia({ media: 'print' });
  expect(await drawings()).toBe(0);
  expect(await grounds()).toEqual([clear, clear]);

  const sheet = await mediaBox();
  expect(Math.abs(sheet.width - 595.28)).toBeLessThanOrEqual(2);
  expect(Math.abs(sheet.height - 841.89)).toBeLessThanOrEqual(2);
});

test('a printed draft private spell carries its Draft and Private badges in the head, with no Edited line', async ({
  page,
}) => {
  const coven = await seedCoven(page, 'Fixture Coven Marks', 'spell-print-marks.test', {
    A: 'owner',
  });
  const { A } = coven.users;
  const spellId = await withSql(async (sql) => {
    const held = await compendiumVariant(sql, 'Rosemary', 'Herb');
    const id = await insertSpell(sql, coven.id, 'Fixture Marked', 'private', A, 'draft');
    await sql`update spells set intent = 'To mark a draft' where id = ${id}`;
    await insertStep(sql, id, held, { quantity: 2, unit: 'g', position: 0 }, A);
    return id;
  });
  await signInAgainAs(page, A);
  await page.goto(`/coven/${coven.slug}/grimoire/${spellId}`);
  const head = page.locator('header.spell-recipe__head');
  const draft = head.getByText('Draft', { exact: true });
  const shared = head.getByText('Private', { exact: true });
  const edited = page.locator('.last-edit');
  // On screen both badges and the Edited line show, so what print does is the print rules' doing.
  await expect(draft).toBeVisible();
  await expect(shared).toBeVisible();
  await expect(edited).toBeVisible();

  await page.emulateMedia({ media: 'print' });
  await expect(edited).toBeHidden();
  await expect(draft).toBeVisible();
  await expect(shared).toBeVisible();
  const box = (locator: Locator) => locator.evaluate((el) => el.getBoundingClientRect().toJSON());
  const title = await box(page.getByRole('heading', { level: 1, name: 'Fixture Marked' }));
  const intent = await box(page.getByText('To mark a draft'));
  for (const badge of [await box(draft), await box(shared)]) {
    expect(badge.top).toBeGreaterThanOrEqual(title.top - 1);
    expect(badge.bottom).toBeLessThanOrEqual(intent.top);
  }
});

test('the printed recipe keeps the Correspondences block and leaves out the side panels', async ({
  page,
}) => {
  const coven = await seedCoven(page, 'Fixture Coven Printed Lists', 'spell-print-lists.test', {
    A: 'owner',
  });
  const { A } = coven.users;
  const spellId = await withSql(async (sql) => {
    const held = await localIngredient(sql, coven.id, A, {
      name: 'Fixture Emberwort',
      nomenclature: 'none',
      elements: ['fire'],
      colors: ['Silver'],
    });
    const id = await insertSpell(
      sql,
      coven.id,
      'Fixture Printed Lists',
      'workspace',
      A,
      'complete',
    );
    await insertStep(sql, id, held, { quantity: 2, unit: 'g', position: 0 }, A);
    return id;
  });
  await signInAgainAs(page, A);
  await page.goto(`/coven/${coven.slug}/grimoire/${spellId}`);

  const block = page.getByRole('region', { name: 'Correspondences' });
  // On screen all three are there, so what print leaves out is the print rules' doing.
  const panels = [
    page.getByRole('region', { name: 'Category Match' }),
    page.getByRole('region', { name: 'In the Cupboard' }),
  ];
  await expect(block).toBeVisible();
  for (const panel of panels) await expect(panel).toBeVisible();

  await page.emulateMedia({ media: 'print' });
  await expect(block).toBeVisible();
  await expect(block.getByRole('button', { name: 'Fire' })).toBeVisible();
  await expect(block.getByRole('button', { name: 'Silver' })).toBeVisible();
  for (const panel of panels) await expect(panel).toBeHidden();
});
