import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { assertNoAccessibilityViolations } from '../axe';
import { recreateE2eDatabase } from '../database';
import { signInAgainAs, signInAs } from '../session';
import { insertSpell, insertStep, localIngredient, seedCoven, withSql } from './coven-ingredients';
import { BAND_WIDTHS, DESKTOP_WIDTH, PHONE_TOUCH, PHONE_WIDTH } from '../breakpoints';
import { requiredDelay, settledBox } from '../waits';
import { makeVariant } from '../../support/fixtures/ingredient';
import { curatedDeityId } from '../../support/db/curated-ids';
import { insertDeityLink } from '../../support/db/insert-ingredient';

test.beforeAll(async () => {
  await recreateE2eDatabase();
});

test(
  'a member or viewer opens a spell full screen with everything the printed spell shows',
  { tag: '@story-85' },
  async ({ page }) => {
    const coven = await seedCoven(page, 'Fixture Coven Eighty-Five', 'story-85.test', {
      A: 'owner',
      B: 'member',
      C: 'viewer',
    });
    const spellId = await withSql(async (sql) => {
      const held = await localIngredient(sql, coven.id, coven.users.A, {
        name: 'Fixture Previewwort',
        nomenclature: 'none',
        variants: [makeVariant({ form: 'Root' })],
      });
      const id = await insertSpell(
        sql,
        coven.id,
        'Fixture Working',
        'workspace',
        coven.users.A,
        'complete',
      );
      await insertStep(sql, id, held, { quantity: 2, unit: 'g', position: 0 }, coven.users.A);
      return id;
    });
    const recipePath = `/coven/${coven.slug}/grimoire/${spellId}`;
    // This story is the pane with nothing but Close; a wake lock sign is story 86's.
    await page.addInitScript(() => Reflect.deleteProperty(Navigator.prototype, 'wakeLock'));

    for (const user of [coven.users.B, coven.users.C]) {
      await signInAgainAs(page, user);
      await page.goto(recipePath);
      const preview = page.getByRole('button', { name: /^Preview Spell/ });
      // Scrolled a little first, so the return to the same place is a fact and not the top.
      await page.evaluate(() => {
        document.body.style.minHeight = '3000px';
        window.scrollTo(0, 120);
      });
      const before = await page.evaluate(() => window.scrollY);
      expect(before).toBeGreaterThan(0);
      await preview.click();
      const pane = page.getByRole('dialog', { name: 'Fixture Working' });
      await expect(pane).toBeVisible();
      const steps = pane.getByRole('list', { name: 'Steps' }).getByRole('listitem');
      await expect(steps).toHaveCount(1);
      await expect(steps).toContainText('Fixture Previewwort');
      await expect(steps).toContainText('2 g');
      await expect(
        pane.getByRole('list', { name: 'Ingredients' }).getByRole('listitem'),
      ).toContainText('Fixture Previewwort');
      await expect(pane.getByRole('button')).toHaveCount(1);
      await expect(pane.getByRole('link')).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(pane).toHaveCount(0);
      await expect(preview).toBeFocused();
      expect(await page.evaluate(() => window.scrollY)).toBe(before);
      await preview.click();
      await page
        .getByRole('dialog', { name: 'Fixture Working' })
        .getByRole('button', { name: 'Close' })
        .click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(preview).toBeFocused();
    }
  },
);

test(
  'the pane is open while the address carries ?preview, so a link or a refresh opens it',
  { tag: '@story-85' },
  async ({ page }) => {
    const coven = await seedCoven(page, 'Fixture Coven Eighty-Five C', 'story-85c.test', {
      A: 'owner',
    });
    const spellId = await withSql((sql) =>
      insertSpell(sql, coven.id, 'Fixture Working', 'workspace', coven.users.A, 'complete'),
    );
    await page.addInitScript(() => Reflect.deleteProperty(Navigator.prototype, 'wakeLock'));
    await signInAgainAs(page, coven.users.A);
    const recipePath = `/coven/${coven.slug}/grimoire/${spellId}`;
    const pane = page.getByRole('dialog', { name: 'Fixture Working' });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto(`${recipePath}?preview`);
    await expect(pane).toBeVisible();
    await page.reload();
    await expect(pane).toBeVisible();
    await pane.getByRole('button', { name: 'Close' }).click();
    await expect(pane).toHaveCount(0);
    expect(new URL(page.url()).searchParams.has('preview')).toBe(false);
    expect(new URL(page.url()).pathname).toBe(recipePath);

    await page.getByRole('button', { name: /^Preview Spell/ }).click();
    await expect(pane).toBeVisible();
    expect(new URL(page.url()).searchParams.has('preview')).toBe(true);
    await page.goBack();
    await expect(pane).toHaveCount(0);
    await page.goForward();
    await expect(pane).toBeVisible();
    expect(errors).toEqual([]);
  },
);

// The pane asks the window for full screen, and a full-screen window refuses to be resized: a test
// that changes the viewport closes the pane first and waits for the window to leave full screen.
async function closePane(page: Page, pane: Locator) {
  await pane.getByRole('button', { name: 'Close' }).click();
  await expect(pane).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
}

// Firefox grows a full-screen window to the screen and ignores a smaller viewport, so a phone's width can only be measured
// without the full screen the pane asks for: iPhone Safari has no element full screen either, and the pane falls back to the dialog.
async function withoutElementFullscreen(page: Page, browserName: string) {
  if (browserName !== 'firefox') return;
  await page.addInitScript(() => {
    for (const prototype of [Element.prototype, HTMLElement.prototype, HTMLHtmlElement.prototype]) {
      Object.defineProperty(prototype, 'requestFullscreen', {
        configurable: true,
        value: undefined,
      });
    }
  });
}

async function seedLongSpell(page: Page, slug: string) {
  const coven = await seedCoven(page, `Fixture Coven ${slug}`, `${slug}.test`, { A: 'owner' });
  const spellId = await withSql(async (sql) => {
    const held = await localIngredient(sql, coven.id, coven.users.A, {
      name: 'Fixture Longwort',
      nomenclature: 'none',
      variants: [makeVariant({ form: 'Root' })],
    });
    const id = await insertSpell(
      sql,
      coven.id,
      'Fixture Long Working',
      'workspace',
      coven.users.A,
      'complete',
    );
    for (let position = 0; position < 24; position++) {
      await insertStep(sql, id, held, { quantity: 1, unit: 'g', position }, coven.users.A);
    }
    return id;
  });
  await page.addInitScript(() => Reflect.deleteProperty(Navigator.prototype, 'wakeLock'));
  await signInAgainAs(page, coven.users.A);
  await page.goto(`/coven/${coven.slug}/grimoire/${spellId}`);
}

async function openLongPane(page: Page) {
  await page.getByRole('button', { name: /^Preview Spell/ }).click();
  const pane = page.getByRole('dialog', { name: 'Fixture Long Working' });
  await expect(pane).toBeVisible();
  return pane;
}

async function longSpell(page: Page, slug: string) {
  await seedLongSpell(page, slug);
  return openLongPane(page);
}

const rect = (locator: Locator) =>
  locator.evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect);

test(
  'the pane ends 2.5rem (40px) above its bottom, at any width',
  { tag: '@story-85' },
  async ({ page }) => {
    await seedLongSpell(page, 'story-85-foot');
    for (const [width, height] of [
      [DESKTOP_WIDTH, 900],
      [PHONE_WIDTH, 844],
    ] as const) {
      await page.setViewportSize({ width, height });
      const pane = await openLongPane(page);
      await pane.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      const foot =
        (await rect(pane)).bottom - (await rect(pane.locator('.spell-preview__content'))).bottom;
      expect(Math.abs(foot - 40), `${width}px`).toBeLessThanOrEqual(1);
      await closePane(page, pane);
    }
  },
);

test(
  'only the pane scrolls while it is open, and its Close scrolls away with the content',
  { tag: '@story-85' },
  async ({ page, isMobile }) => {
    test.skip(isMobile, 'Mouse wheel is not supported in mobile WebKit');
    await page.setViewportSize({ width: PHONE_WIDTH, height: 844 });
    const pane = await longSpell(page, 'story-85-lock');
    const close = pane.getByRole('button', { name: 'Close' });
    // The page behind is long enough to scroll, which is what the pane must not let happen.
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(900);
    const scrolled = await page.evaluate(() => window.scrollY);
    const paneTop = (await rect(pane)).top;
    await pane.hover();
    await page.mouse.wheel(0, 400);
    await expect.poll(() => pane.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
    expect((await rect(close)).bottom).toBeLessThan(paneTop);
    await page.keyboard.press('Escape');
    await expect(pane).toHaveCount(0);
  },
);

test('a non-member gets a 404 for the spell', { tag: '@story-85' }, async ({ page }) => {
  const coven = await seedCoven(page, 'Fixture Coven Eighty-Five B', 'story-85b.test', {
    A: 'owner',
    B: 'member',
  });
  const spellId = await withSql((sql) =>
    insertSpell(sql, coven.id, 'Fixture Working', 'workspace', coven.users.A, 'complete'),
  );
  const recipePath = `/coven/${coven.slug}/grimoire/${spellId}`;
  // The precondition: the same address opens for a member, so the 404 below is the guard's.
  await signInAgainAs(page, coven.users.B);
  expect((await page.goto(recipePath))?.status()).toBe(200);
  await expect(page.getByRole('button', { name: /^Preview Spell/ })).toBeVisible();
  await signInAs(page, 'd@story-85b.test');
  expect((await page.goto(recipePath))?.status()).toBe(404);
  await expect(page.getByRole('button', { name: /^Preview Spell/ })).toHaveCount(0);
});

// Keeping the screen awake in the pane (story 86). The browser's lock is stood in for by one that counts, since a
// headless browser grants none.
test(
  'the pane keeps the screen awake, says so, and lets it be turned off',
  { tag: '@story-86' },
  async ({ page }) => {
    const coven = await seedCoven(page, 'Fixture Coven Eighty-Six', 'story-86.test', {
      A: 'owner',
      B: 'member',
    });
    const spellId = await withSql((sql) =>
      insertSpell(sql, coven.id, 'Fixture Working', 'workspace', coven.users.A, 'complete'),
    );
    await page.addInitScript(() => {
      const counts = { requests: 0, releases: 0 };
      Reflect.set(window, 'wakeCounts', counts);
      Object.defineProperty(navigator, 'wakeLock', {
        configurable: true,
        value: {
          request: () => {
            counts.requests += 1;
            const listeners: (() => void)[] = [];
            return Promise.resolve({
              addEventListener: (_type: string, fn: () => void) => listeners.push(fn),
              release: () => {
                counts.releases += 1;
                listeners.forEach((fn) => fn());
                return Promise.resolve();
              },
            });
          },
        },
      });
    });
    const counts = () =>
      page.evaluate(
        () => Reflect.get(window, 'wakeCounts') as { requests: number; releases: number },
      );
    await signInAgainAs(page, coven.users.B);
    await page.goto(`/coven/${coven.slug}/grimoire/${spellId}`);
    await page.getByRole('button', { name: /^Preview Spell/ }).click();
    const pane = page.getByRole('dialog', { name: 'Fixture Working' });
    const awake = pane.getByRole('button', { name: 'Screen Awake' });
    await expect(awake).toHaveAttribute('aria-pressed', 'true');
    expect(await counts()).toEqual({ requests: 1, releases: 0 });
    // Sweep gap: the spell preview pane with Screen Awake pressed.
    await assertNoAccessibilityViolations(page);
    const scene = pane.locator('.spell-preview__scene');
    await expect(scene).toHaveAttribute('aria-hidden', 'true');
    const running = () =>
      scene.evaluate(
        (el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
      );
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    expect(await running()).toBeGreaterThan(0);
    // An ember crosses a stop on its path at one speed: the same distance in the hundredth of its
    // life before the stop as after it. Checked by setting the animation's time, not by sampling.
    const stride = await pane
      .locator('.spell-preview__ember--edge')
      .first()
      .evaluate((el) => {
        const flight = el.getAnimations().find((a) => (a.effect as KeyframeEffect).target === el);
        if (!flight) throw new Error('the ember has no flight animation');
        const { delay, duration } = flight.effect!.getTiming() as {
          delay: number;
          duration: number;
        };
        flight.pause();
        const yAt = (fraction: number): number => {
          flight.currentTime = delay + duration * fraction;
          return el.getBoundingClientRect().top;
        };
        return [yAt(0.29) - yAt(0.3), yAt(0.3) - yAt(0.31)];
      });
    expect(Math.abs(stride[0] - stride[1])).toBeLessThan(0.5);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await running()).toBe(0);
    await awake.click();
    await expect(awake).toHaveAttribute('aria-pressed', 'false');
    expect(await counts()).toEqual({ requests: 1, releases: 1 });
    await awake.click();
    await expect(awake).toHaveAttribute('aria-pressed', 'true');
    expect(await counts()).toEqual({ requests: 2, releases: 1 });
    await pane.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await counts()).toEqual({ requests: 2, releases: 2 });
  },
);

test(
  'the pane sets the Ingredients beside the steps and spaces the parts as the printed page does',
  { tag: '@story-85' },
  async ({ page, browserName }) => {
    await withoutElementFullscreen(page, browserName);
    const coven = await seedCoven(page, 'Fixture Coven Columns', 'preview-columns.test', {
      A: 'owner',
    });
    const { A } = coven.users;
    const spellId = await withSql(async (sql) => {
      const first = await localIngredient(sql, coven.id, A, {
        name: 'Fixture Columnwort',
        nomenclature: 'none',
        variants: [makeVariant({ form: 'Root' })],
      });
      const second = await localIngredient(sql, coven.id, A, {
        name: 'Fixture Rowbane',
        nomenclature: 'none',
        variants: [makeVariant({ form: 'Leaf' })],
      });
      const id = await insertSpell(sql, coven.id, 'Fixture Columns', 'workspace', A, 'complete');
      await sql`update spells set intent = 'To set things side by side through a long night of careful work, when the lamp is low and the pen must not shake, and the page must be finished before the household wakes', jar_description = '4 oz jar', note = 'Seal it well, and keep the jar sealed until the moon turns, then open it only in daylight and never where a draught can reach the wax.' where id = ${id}`;
      await insertStep(sql, id, first, { quantity: 2, unit: 'g', position: 0 }, A);
      await insertStep(sql, id, second, { quantity: 3, unit: 'g', position: 1 }, A);
      return id;
    });
    await signInAgainAs(page, A);
    await page.setViewportSize({ width: DESKTOP_WIDTH, height: 1000 });
    await page.goto(`/coven/${coven.slug}/grimoire/${spellId}`);

    // In rem so paper's smaller type does not count: the gaps between the parts, and the lines the intent and the note break into, which match only when the two columns hold the same characters.
    const layout = () =>
      page.evaluate(() => {
        const pane = document.querySelector('.spell-preview[open]');
        const root = pane ?? document;
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const box = (sel: string) => root.querySelector(sel)!.getBoundingClientRect();
        const lines = (sel: string) => {
          const range = document.createRange();
          range.selectNodeContents(root.querySelector(sel)!);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
        };
        const title = box(pane ? '.spell-preview__title' : '.spell-recipe__head h1');
        const lead = box('.spell-recipe__lead');
        const facts = box('.spell-recipe__facts-box');
        const summary = box('.spell-recipe__summary');
        const note = box('.spell-recipe__note');
        const [one, two] = [...root.querySelector('.spell-recipe__steps')!.children].map((el) =>
          el.getBoundingClientRect(),
        );
        return {
          headToLead: (lead.top - title.bottom) / rem,
          leadToFacts: (facts.top - lead.bottom) / rem,
          factsToRow: (summary.top - facts.bottom) / rem,
          rowToNote: (note.top - Math.max(summary.bottom, two!.bottom)) / rem,
          stepToStep: (two!.top - one!.bottom) / rem,
          intentLines: lines('.spell-recipe__intent'),
          noteLines: lines('.spell-recipe__note'),
        };
      });
    await page.emulateMedia({ media: 'print' });
    const printed = await layout();
    await page.emulateMedia({ media: 'screen' });

    const box = (locator: Locator) =>
      locator.evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect);
    await page.getByRole('button', { name: /^Preview Spell/ }).click();
    const pane = page.getByRole('dialog', { name: 'Fixture Columns' });
    await expect(pane).toBeVisible();
    const heading = pane.getByRole('heading', { name: 'Ingredients' });
    const instructions = pane.getByRole('heading', { name: 'Steps', exact: true });
    const ingredients = pane.getByRole('list', { name: 'Ingredients' });
    const steps = pane.getByRole('list', { name: 'Steps' });

    expect((await box(ingredients)).right).toBeLessThanOrEqual((await box(steps)).left);
    expect(Math.abs((await box(heading)).top - (await box(instructions)).top)).toBeLessThanOrEqual(
      1,
    );
    expect((await box(instructions)).bottom).toBeLessThanOrEqual((await box(steps)).top);
    const close = await box(pane.getByRole('button', { name: 'Close' }));
    const content = await box(pane.locator('.spell-preview__content'));
    expect(Math.abs(close.right - content.right)).toBeLessThanOrEqual(1);
    // The pane's gaps are the printed page's, and its lines break where the printed ones do. Why
    // they could differ: the paper is 180mm wide at an 11pt root and the pane 742px at 16px.
    const shown = await layout();
    expect(printed.intentLines).toBeGreaterThan(1);
    expect(shown.intentLines).toBe(printed.intentLines);
    expect(shown.noteLines).toBe(printed.noteLines);
    for (const gap of [
      'headToLead',
      'leadToFacts',
      'factsToRow',
      'rowToNote',
      'stepToStep',
    ] as const) {
      // Within a tenth of a rem: paper's 11pt lines round to whole pixels differently.
      expect(Math.abs(shown[gap] - printed[gap]), gap).toBeLessThan(0.1);
    }

    // A phone: Ingredients above the steps. The window cannot be resized while the pane holds it
    // full screen, so each width closes the pane, resizes, and opens it again.
    await closePane(page, pane);
    await page.setViewportSize({ width: PHONE_WIDTH, height: 844 });
    await page.getByRole('button', { name: /^Preview Spell/ }).click();
    await expect(pane).toBeVisible();
    expect((await box(ingredients)).bottom).toBeLessThanOrEqual((await box(steps)).top);

    // The paper behind the pane is the burn hole's spread shadow, whose far corner is rounded by the
    // spread: it must reach past the pane's top-left corner, or a dark cut shows there. A window not
    // much taller than wide is where a short spread fell short.
    await closePane(page, pane);
    await page.setViewportSize({ width: BAND_WIDTHS.tablet, height: 755 });
    await page.getByRole('button', { name: /^Preview Spell/ }).click();
    await expect(pane).toBeVisible();
    const paper = await pane.locator('.spell-preview__face-hole').evaluate((hole) => {
      const rect = hole.getBoundingClientRect();
      const spread = parseFloat(getComputedStyle(hole).boxShadow.split(' ').pop() ?? '0');
      return { spread, reach: Math.hypot(rect.left, rect.top) };
    });
    expect(paper.spread).toBeGreaterThan(paper.reach);
  },
);

// The pane's top row is at the window's top edge, where a phone's camera cutout is. A tip beside the eye is level with the
// cutout's band; one below the eye is clear of it. A headless browser has no cutout, so this asserts the tip's place, not the inset.
test(
  'the eye tip opens below the eye, inside the phone window',
  { tag: '@story-86' },
  async ({ page, browserName }) => {
    await withoutElementFullscreen(page, browserName);
    const coven = await seedCoven(page, 'Fixture Coven Tip', 'preview-eye-tip.test', {
      A: 'owner',
      B: 'member',
    });
    const spellId = await withSql((sql) =>
      insertSpell(sql, coven.id, 'Fixture Working', 'workspace', coven.users.A, 'complete'),
    );
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'wakeLock', {
        configurable: true,
        value: {
          request: () =>
            Promise.resolve({
              addEventListener: () => undefined,
              release: () => Promise.resolve(),
            }),
        },
      });
    });
    await page.setViewportSize({ width: PHONE_WIDTH, height: 780 });
    await signInAgainAs(page, coven.users.B);
    await page.goto(`/coven/${coven.slug}/grimoire/${spellId}`);
    await page.getByRole('button', { name: /^Preview Spell/ }).click();
    const pane = page.getByRole('dialog', { name: 'Fixture Working' });
    const awake = pane.getByRole('button', { name: 'Screen Awake' });
    await awake.focus();
    const tip = pane.getByRole('tooltip', { includeHidden: true });
    await expect(tip).toBeVisible();
    const button = await awake.boundingBox();
    const bubble = await settledBox(tip);
    const viewport = page.viewportSize();
    if (!button || !bubble || !viewport) throw new Error('nothing to measure');
    expect(bubble.y).toBeGreaterThanOrEqual(button.y + button.height);
    expect(bubble.x).toBeGreaterThanOrEqual(0);
    expect(bubble.x + bubble.width).toBeLessThanOrEqual(viewport.width);
  },
);

/** Two ingredients with different correspondences, sharing Silver, the first also giving a keeper-listed deity with another name, in a spell a viewer opens; returns the block. */
async function openCorrespondences(page: Page, name: string, domain: string): Promise<Locator> {
  const coven = await seedCoven(page, name, domain, {
    A: 'owner',
    C: 'viewer',
  });
  const { A, C } = coven.users;
  const spellId = await withSql(async (sql) => {
    const ember = await localIngredient(sql, coven.id, A, {
      name: 'Fixture Emberwort',
      nomenclature: 'none',
      elements: ['fire'],
      colors: ['Silver'],
      variants: [makeVariant({ form: 'Root' })],
    });
    const tide = await localIngredient(sql, coven.id, A, {
      name: 'Fixture Tidewort',
      nomenclature: 'none',
      elements: ['water'],
      colors: ['Silver'],
      variants: [makeVariant({ form: 'Leaf' })],
    });
    // Hecate is the standard seed's, listed with the other name Hekate.
    await insertDeityLink(sql, ember.ingredientId, await curatedDeityId(sql, 'Hecate'), 0, A);
    const id = await insertSpell(sql, coven.id, 'Fixture Working', 'workspace', A, 'complete');
    await insertStep(sql, id, ember, { quantity: 2, unit: 'g', position: 0 }, A);
    await insertStep(sql, id, tide, { quantity: 3, unit: 'g', position: 1 }, A);
    return id;
  });
  await page.addInitScript(() => Reflect.deleteProperty(Navigator.prototype, 'wakeLock'));
  await signInAgainAs(page, C);
  await page.goto(`/coven/${coven.slug}/grimoire/${spellId}`);

  return page.getByRole('region', { name: 'Correspondences' });
}

test(
  "a spell's page gathers its ingredients' correspondences, each value naming the ingredients that gave it",
  { tag: '@story-85' },
  async ({ page }) => {
    const block = await openCorrespondences(
      page,
      'Fixture Coven Correspondences',
      'story-85c.test',
    );
    await expect(block).toBeVisible();
    const fire = block.getByRole('button', { name: 'Fire' });
    await expect(fire).toBeVisible();
    await expect(block.getByRole('button', { name: 'Water' })).toBeVisible();
    // Both ingredients give Silver, and the block shows it once.
    const silver = block.getByRole('button', { name: 'Silver' });
    await expect(silver).toHaveCount(1);

    const givenBy = page.getByRole('tooltip').getByRole('list', { name: 'Given By' });
    await fire.focus();
    await expect(givenBy.getByRole('listitem')).toHaveText(['Fixture Emberwort (Root)']);
    await silver.focus();
    await expect(givenBy.getByRole('listitem')).toHaveText([
      'Fixture Emberwort (Root)',
      'Fixture Tidewort (Leaf)',
    ]);

    await block.getByRole('button', { name: /^Hecate\b/ }).focus();
    await expect(
      page.getByRole('tooltip').getByRole('list', { name: 'Also Called' }).getByRole('listitem'),
    ).toHaveText(['Hekate']);
    await expect(givenBy.getByRole('listitem')).toHaveText(['Fixture Emberwort (Root)']);
    await assertNoAccessibilityViolations(page);
  },
);

test.describe('on a touch phone', () => {
  test.use(PHONE_TOUCH);

  test(
    'a tap on a correspondence value opens its tip and leaves it open',
    { tag: '@story-85' },
    async ({ page }) => {
      const block = await openCorrespondences(page, 'Fixture Coven Tapped Tip', 'story-85t.test');
      const silver = block.getByRole('button', { name: 'Silver' });
      await expect(silver).not.toBeFocused();

      await silver.tap();
      const tip = page.getByRole('tooltip');
      await expect(tip).toBeVisible();
      // "Still open" has no event to wait on, so this waits on the clock instead, past the
      // 150ms close delay a stray close after the tap would take.
      await requiredDelay(500, 'a tip staying open fires no event to wait on');
      await expect(tip).toBeVisible();
      await expect(tip.getByRole('list', { name: 'Given By' }).getByRole('listitem')).toHaveText([
        'Fixture Emberwort (Root)',
        'Fixture Tidewort (Leaf)',
      ]);
    },
  );
});
