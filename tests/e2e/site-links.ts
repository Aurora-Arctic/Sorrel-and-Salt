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
