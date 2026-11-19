import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { DESKTOP_WIDTH, PHONE_WIDTH } from './breakpoints';
import { recreateE2eDatabase } from './database';
import { signInAs } from './session';
import { hydrated } from './waits';

// A tab strip opens at its first tab; only when the current tab would then be hidden does it scroll, and only as far as
// brings that tab fully into view at the row's right-hand edge, never to centre it (claude-docs/components/tabbed-page.md).
// Layout has no happy-dom, so the browser measures the strip.

test.beforeAll(async () => {
  await recreateE2eDatabase();
});

const STRIP = '.tabbed-page__row';

/**
 * The strip as it opened. Every length is in the row's scrolled content, from the start of its visible box: where the
 * current tab ends, how far the row would scroll to centre that tab (held to the scroll range), and the gap between
 * the tab's right edge and the row's visible right edge as it stands.
 */
async function stripOf(page: Page) {
  await hydrated(page, `${STRIP} a`);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  return page.locator(STRIP).evaluate((row) => {
    const current = row.querySelector<HTMLElement>('a[aria-current="page"]')!;
    const box = row.getBoundingClientRect();
    const tab = current.getBoundingClientRect();
    const visibleStart = box.left + row.clientLeft;
    const visibleEnd = visibleStart + row.clientWidth;
    const overflow = row.scrollWidth - row.clientWidth;
    const tabEnd = tab.right - visibleStart + row.scrollLeft;
    const centre = tab.left + tab.width / 2 - visibleStart + row.scrollLeft;
    return {
      scrollLeft: row.scrollLeft,
      overflow,
      currentTab: current.textContent,
      firstStart: Math.round(row.querySelector('a')!.getBoundingClientRect().left - visibleStart),
      fitsAtStart: tabEnd <= row.clientWidth + 1,
      centred: Math.min(Math.max(centre - row.clientWidth / 2, 0), overflow),
      rightGap: visibleEnd - tab.right,
    };
  });
}

type Opens =
  /** The current tab fits with the row at its start. */
  | { at: 'start' }
  /** The current tab is hidden at the start; `pastCentre` says centring it would scroll further than the right edge does. */
  | { at: 'end'; pastCentre: boolean };

const STRIPS: [path: string, width: number, current: string, opens: Opens][] = [
  ['/keepers/support', PHONE_WIDTH, 'Needs Staff', { at: 'start' }],
  ['/keepers/invitation-cards', PHONE_WIDTH, 'Invitation Cards', { at: 'start' }],
  [
    '/keepers/support?view=waiting',
    PHONE_WIDTH,
    'Waiting on Sender',
    { at: 'end', pastCentre: true },
  ],
  // The last tab: centring it and bringing it to the right edge both scroll the row to its end.
  ['/keepers/documents', DESKTOP_WIDTH, 'Email Updates', { at: 'end', pastCentre: false }],
  ['/keepers/documents', PHONE_WIDTH, 'Email Updates', { at: 'end', pastCentre: false }],
  ['/keepers/card-sign-ups', PHONE_WIDTH, 'Card Sign-Ups', { at: 'end', pastCentre: false }],
];

STRIPS.forEach(([path, width, current, opens], at) => {
  test(`at ${width}px the tab strip on ${path} opens at its ${opens.at === 'start' ? 'first tab' : 'current tab, at the right-hand edge'}`, async ({
    page,
  }) => {
    await signInAs(page, `tab-strip-${at}@tab-strip-start.test`, ['discord'], 'admin');
    await page.setViewportSize({ width, height: 800 });
    await page.goto(path);

    const strip = await stripOf(page);
    // Why the strip could have opened elsewhere: it is wider than its track, so it scrolls.
    expect(strip.overflow).toBeGreaterThan(0);
    expect(strip.currentTab).toMatch(new RegExp(`^${current}`));

    if (opens.at === 'start') {
      expect(strip.fitsAtStart).toBe(true);
      expect(strip.scrollLeft).toBe(0);
      expect(strip.firstStart).toBeGreaterThanOrEqual(0);
      return;
    }

    // Why it must scroll at all: at the row's start the current tab is hidden.
    expect(strip.fitsAtStart).toBe(false);
    expect(Math.abs(strip.rightGap)).toBeLessThanOrEqual(1);
    if (opens.pastCentre) {
      // Why centring would be wrong here: it would carry the row further than the right edge needs.
      expect(strip.centred).toBeGreaterThan(strip.scrollLeft + 1);
    } else {
      expect(strip.scrollLeft).toBeLessThanOrEqual(strip.centred + 1);
    }
  });
});
