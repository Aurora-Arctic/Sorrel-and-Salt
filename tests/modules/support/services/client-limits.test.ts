import { beforeEach, describe, expect, it } from 'vitest';
import type postgres from 'postgres';
import { RateLimited } from '@/lib/errors';
import { assertUnderClientLimit, type ClientLimitName } from '@/modules/support';
import { useTestDatabase } from '../../../support/db/database';

// The per-client limits on the GraphQL route, the compendium page and the help search page, counted per client
// address in `support_send_counts` (claude-docs/auth/rate-limiting.md).

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

beforeEach(async () => {
  await sql`truncate support_send_counts`;
});

const IP = '203.0.113.30';
const OTHER_IP = '198.51.100.30';
const START = new Date('2026-12-09T12:00:00Z');

/** The agreed limits: requests allowed per window, and the window in seconds. */
const LIMITS: [ClientLimitName, number, number][] = [
  ['graphql', 100, 10],
  ['compendium', 30, 10],
  ['help-search', 30, 10],
];

/** The refusal `count`'s call throws, or undefined when it passes. */
async function failureOf(call: Promise<void>): Promise<unknown> {
  try {
    await call;
    return undefined;
  } catch (error) {
    return error;
  }
}

async function fill(name: ClientLimitName, limit: number, clientIp = IP, now = START) {
  for (let request = 0; request < limit; request += 1) {
    await assertUnderClientLimit(name, clientIp, now);
  }
}

describe.each(LIMITS)('the %s limit, %i requests per %i seconds', (name, limit, windowSeconds) => {
  it('passes every request up to the limit and refuses the next with the seconds to wait', async () => {
    await fill(name, limit);

    const refusal = await failureOf(assertUnderClientLimit(name, IP, START));

    expect(refusal).toBeInstanceOf(RateLimited);
    const { retryAfterSeconds } = refusal as RateLimited;
    expect(retryAfterSeconds).toBeGreaterThan(0);
    expect(retryAfterSeconds).toBeLessThanOrEqual(windowSeconds);
  });

  it('lets the address through again once the window has passed', async () => {
    await fill(name, limit);
    // Why it could have been refused: the address is over the limit inside the window.
    expect(await failureOf(assertUnderClientLimit(name, IP, START))).toBeInstanceOf(RateLimited);

    const later = new Date(START.getTime() + windowSeconds * 1000 + 1);

    expect(await failureOf(assertUnderClientLimit(name, IP, later))).toBeUndefined();
  });

  it('counts each client address on its own', async () => {
    await fill(name, limit);

    expect(await failureOf(assertUnderClientLimit(name, OTHER_IP, START))).toBeUndefined();
    // Why the other address passing proves the split: this one is still over.
    expect(await failureOf(assertUnderClientLimit(name, IP, START))).toBeInstanceOf(RateLimited);
  });

  it('never counts a request with no client address', async () => {
    for (let request = 0; request <= limit + 5; request += 1) {
      expect(await failureOf(assertUnderClientLimit(name, null, START))).toBeUndefined();
    }
    expect(await sql`select id from support_send_counts`).toEqual([]);

    // Why the table could have held a row: a request with an address writes one.
    await assertUnderClientLimit(name, IP, START);
    expect(await sql`select id from support_send_counts`).toHaveLength(1);
  });
});

describe('the counts', () => {
  it('keep each limit apart, so a full count on one page leaves the other pages and the route open', async () => {
    await fill('compendium', 30);
    expect(await failureOf(assertUnderClientLimit('compendium', IP, START))).toBeInstanceOf(
      RateLimited,
    );

    expect(await failureOf(assertUnderClientLimit('help-search', IP, START))).toBeUndefined();
    expect(await failureOf(assertUnderClientLimit('graphql', IP, START))).toBeUndefined();
  });

  it('are kept under a key that is not the address itself', async () => {
    await assertUnderClientLimit('graphql', IP, START);

    const rows = await sql<{ key: string }[]>`select key from support_send_counts`;
    expect(rows).toHaveLength(1);
    expect(rows[0].key).not.toContain(IP);
  });
});
