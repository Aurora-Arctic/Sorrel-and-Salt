import type { Page } from '@playwright/test';
import { shortDayInZone } from '@/lib/utc';

// As the cards table prints a new batch's expiry.
export function defaultExpiryDay(now = new Date()): string {
  return shortDayInZone(
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 90)),
    'UTC',
  );
}

// Start it before pressing Mint Cards; the tokens are answered this once.
export async function mintedLinks(page: Page): Promise<string[]> {
  const response = await page.waitForResponse(
    (r) =>
      r.url().includes('/api/graphql') &&
      (r.request().postData() ?? '').includes('createInvitationCards'),
  );
  const body = (await response.json()) as {
    data: { createInvitationCards: { tokens: string[] } };
  };
  const origin = new URL(page.url()).origin;
  return body.data.createInvitationCards.tokens.map((token) => `${origin}/i/${token}`);
}
