import type { Locator } from '@playwright/test';
import { test, expect } from '../fixtures';
import { assertNoAccessibilityViolations } from '../axe';
import { recreateE2eDatabase } from '../database';
import { signInAgainAs } from '../session';
import {
  applyFilters,
  cardsIn,
  grimoireList,
  insertSpell,
  insertStep,
  localIngredient,
  openFilters,
  seedCoven,
  withSql,
} from './coven-ingredients';

// @story-97: a Practitioner picks correspondences in the Grimoire's Filters and finds only the
// spells whose ingredients have one of them.

test.beforeAll(async () => {
  await recreateE2eDatabase();
});

async function pickCorrespondence(panel: Locator, text: string, option: RegExp): Promise<void> {
  await panel.getByRole('combobox', { name: 'Correspondences' }).fill(text);
  await panel.page().getByRole('option', { name: option }).click();
}

test.describe('Story 97: Find Spells by a Correspondence', { tag: '@story-97' }, () => {
  test('a Practitioner picks a correspondence and finds only the spells that have it', async ({
    page,
  }) => {
    const coven = await seedCoven(page, 'Fixture Coven Correspondences', 'story-97.test', {
      A: 'owner',
      B: 'member',
    });
    const { A, B } = coven.users;
    await withSql(async (sql) => {
      const ember = await localIngredient(sql, coven.id, A, {
        name: 'Fixture Emberwort',
        nomenclature: 'none',
        elements: ['fire'],
      });
      const tide = await localIngredient(sql, coven.id, A, {
        name: 'Fixture Tidewort',
        nomenclature: 'none',
        elements: ['water'],
        deities: ['Testmars'],
      });
      const stone = await localIngredient(sql, coven.id, A, {
        name: 'Fixture Stonewort',
        nomenclature: 'none',
        elements: ['earth'],
        celestialBodies: ['Testmars'],
      });
      const spells: [string, typeof ember, 'workspace' | 'private'][] = [
        ['Fixture Ember Working', ember, 'workspace'],
        ['Fixture Tide Working', tide, 'workspace'],
        ['Fixture Stone Working', stone, 'workspace'],
        // A's own: B never sees it, so it adds nothing to B's count of Fire.
        ['Fixture Hidden Working', ember, 'private'],
      ];
      for (const [title, held, visibility] of spells) {
        const id = await insertSpell(sql, coven.id, title, visibility, A, 'complete');
        await insertStep(sql, id, held, { quantity: 2, unit: 'g', position: 0 }, A);
      }
    });
    await signInAgainAs(page, B);
    await page.goto(`/coven/${coven.slug}/grimoire`);
    const cards = cardsIn(grimoireList(page, 'Spells'));
    await expect(cards).toHaveCount(3);

    await test.step('the Practitioner picks Fire, offered with the one spell they can read', async () => {
      const panel = await openFilters(page);
      await pickCorrespondence(panel, 'Fire', /^Element: Fire\D*1\b/);
      await applyFilters(page, panel);
      expect(new URL(page.url()).searchParams.getAll('correspondence')).toEqual(['element:fire']);
      await expect(cards).toHaveCount(1);
      await expect(cards.first()).toContainText('Fixture Ember Working');
    });

    await test.step('adding the deity Testmars finds its spell too, and not the planet’s', async () => {
      const panel = await openFilters(page);
      await pickCorrespondence(panel, 'Testmars', /^Deity: Testmars\D*1\b/);
      await applyFilters(page, panel);
      await expect(cards).toHaveCount(2);
      await expect(cards.filter({ hasText: 'Fixture Ember Working' })).toHaveCount(1);
      await expect(cards.filter({ hasText: 'Fixture Tide Working' })).toHaveCount(1);
      await expect(cards.filter({ hasText: 'Fixture Stone Working' })).toHaveCount(0);
      await assertNoAccessibilityViolations(page);
    });
  });
});
