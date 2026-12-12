import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';

/**
 * The bar's link to a site page. Where the bar's Site nav is hidden (a phone, a tablet), its links
 * live in the account menu, or in the Menu button for a signed-out visitor, so this opens that first.
 * Call it once per link: opening the menu twice would close it.
 */
export async function siteLink(page: Page, name: string | RegExp): Promise<Locator> {
  const nav = page.getByRole('navigation', { name: 'Site' });
  if (await nav.isVisible())
    return nav.getByRole('link', { name, exact: typeof name === 'string' });
  await page
    .getByRole('banner')
    .locator('.account-menu__button, .menu-button > button')
    .first()
    .click();
  return page.getByRole('link', { name, exact: typeof name === 'string' });
}

/** Whether the bar's Site nav is on screen, so a test asserting on it knows to look in the menu. */
export async function siteNavInBar(page: Page): Promise<boolean> {
  return page.getByRole('navigation', { name: 'Site' }).isVisible();
}

/** Asserts the bar offers a link to a site page, in the Site nav or, where that is hidden, in the menu it folds into. */
export async function expectSiteLink(page: Page, name: string | RegExp): Promise<void> {
  const link = await siteLink(page, name);
  await expect(link).toBeVisible();
  // Closes the menu a narrow bar opened; the Escape key reaches nothing where the nav is in the bar.
  if (!(await siteNavInBar(page))) await page.keyboard.press('Escape');
}

/**
 * A link in the Curator or Keepers section nav. The nav keeps its later tabs behind More when the row
 * is too narrow for them, so this opens More when the link is not in the row. Call it once per link.
 */
export async function sectionNavLink(
  page: Page,
  navName: 'Curator' | 'Keepers',
  name: string,
): Promise<Locator> {
  const nav = page.getByRole('navigation', { name: navName });
  const inRow = nav.getByRole('link', { name, exact: true }).filter({ visible: true });
  const more = nav.getByRole('button', { name: 'More', exact: true });
  // The row is fitted after the first paint, so wait for it to settle on one of the two.
  await expect.poll(async () => (await inRow.count()) > 0 || (await more.isVisible())).toBe(true);
  if ((await inRow.count()) === 0) await more.click();
  return inRow.first();
}
