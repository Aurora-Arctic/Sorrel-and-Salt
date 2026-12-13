import { expect, type Locator, type Page, type Response } from '@playwright/test';
import type { Box } from './types';

/** Waits until React has hydrated the element, so a click is the app's navigation and not a full page load. */
export async function hydrated(page: Page, selector: string): Promise<void> {
  await page.waitForFunction((target) => {
    const element = document.querySelector(target);
    return !!element && Object.keys(element).some((key) => key.startsWith('__reactProps$'));
  }, selector);
}

/** A wait that is itself the requirement (a timer, a throttle, a debounce); the reason says why no state can stand in for it. */
export async function requiredDelay(ms: number, reason: string): Promise<void> {
  void reason;
  await new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/** The pause between two polls of something outside the browser (a database, a mail server) that has no state to wait on. */
export function pauseBetweenPolls(ms: number, reason: string): Promise<void> {
  void reason;
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/** Runs the page's faked clock on in `step` ms steps until the assertion holds, for timers that chain (retries) or fire after a debounce. */
export async function runClockUntil(
  page: Page,
  assertion: () => void | Promise<void>,
  { step = 3_000, timeout = 20_000 }: { step?: number; timeout?: number } = {},
): Promise<void> {
  await expect(async () => {
    await page.clock.runFor(step);
    await assertion();
  }).toPass({ timeout });
}

/** Polls a reading until two reads in a row are equal and not null, and returns it, for values that move for a moment after the page looks ready. */
export async function settled<T>(read: () => Promise<T>): Promise<T> {
  const state: { last: string; value: T | undefined } = { last: '', value: undefined };
  await expect
    .poll(async () => {
      state.value = await read();
      const now = JSON.stringify(state.value);
      const same = state.value != null && now === state.last;
      state.last = now;
      return same;
    })
    .toBe(true);
  return state.value as T;
}

/** A floating element's box once it holds still, since Floating UI places it a moment after it is visible. */
export const settledBox = (element: Locator): Promise<Box | null> =>
  settled(() => element.boundingBox());

const INTERRUPTED = /interrupted by another navigation|NS_BINDING_ABORTED/;

/**
 * Opens a page the app answers with a redirect. WebKit and Firefox reject the goto itself when the streamed redirect
 * replaces it ("interrupted by another navigation", NS_BINDING_ABORTED) where Chromium resolves it, so that rejection is
 * the redirect arriving; the caller asserts where the page ended.
 */
export async function gotoRedirected(page: Page, url: string): Promise<void> {
  try {
    await page.goto(url, { waitUntil: 'commit' });
  } catch (error) {
    if (!INTERRUPTED.test(String(error))) throw error;
  }
}

/**
 * Opens a page that is not itself redirected, after one that may still be finishing a navigation of its own (a saved
 * form's follow-on, a closed modal's URL update). WebKit and Firefox reject a goto that such a navigation cuts off, so
 * it is tried once more after the page has stopped moving.
 */
export async function gotoSettled(page: Page, url: string): Promise<Response | null> {
  try {
    return await page.goto(url);
  } catch (error) {
    if (!INTERRUPTED.test(String(error))) throw error;
    await page.waitForLoadState('load');
    return page.goto(url);
  }
}

/**
 * Reloads once the page has no request in flight. Firefox aborts a reload that lands while the app is still
 * finishing the follow-on request of a save (NS_BINDING_ABORTED); Chromium tolerates it.
 */
export async function reloadWhenIdle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await page.reload();
}
