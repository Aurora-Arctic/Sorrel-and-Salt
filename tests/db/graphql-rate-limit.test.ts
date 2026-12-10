import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type postgres from 'postgres';
import { useTestDatabase } from '../support/db/database';
import { WARM_IMPORT_TIMEOUT } from '../support/warm-import';
import { sessionStateFromHeaders } from '../support/request-session';

// The GraphQL route's per-client limit: 100 requests per client address in 10 seconds, the next answered 429 with
// Retry-After, counted in `support_send_counts` (claude-docs/auth/rate-limiting.md).

vi.mock('@/lib/request-session', () => import('../support/request-session'));

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

const ENDPOINT = 'https://sorrelandsalt.com/api/graphql';
const IP = '203.0.113.40';
const OTHER_IP = '198.51.100.40';
const LIMIT = 100;
const WINDOW_MS = 10_000;

let POST: (typeof import('@/app/api/graphql/route'))['POST'];

beforeAll(async () => {
  vi.stubEnv('NODE_ENV', 'production');
  // Production mode requires the secret the count keys are hashed under; no real one is read.
  vi.stubEnv('BETTER_AUTH_SECRET', 'production-test-secret-at-least-32-characters-long');
  ({ POST } = await import('@/app/api/graphql/route'));
}, WARM_IMPORT_TIMEOUT);
afterAll(() => vi.unstubAllEnvs());

beforeEach(async () => {
  sessionStateFromHeaders.mockResolvedValue({
    session: null,
    emailVerified: false,
    termsAgreed: false,
    sessionFresh: false,
  });
  await sql`truncate support_send_counts`;
});
afterEach(() => {
  vi.useRealTimers();
});

/** One trivial query, from `clientIp` through Vercel's header, or from no address at all. */
const post = (clientIp: string | null) =>
  POST(
    new Request(ENDPOINT, {
      method: 'POST',
      headers: {
        host: 'sorrelandsalt.com',
        origin: 'https://sorrelandsalt.com',
        'content-type': 'application/json',
        ...(clientIp && { 'x-vercel-forwarded-for': clientIp }),
      },
      body: JSON.stringify({ query: '{ __typename }' }),
    }),
  );

/** Sends `count` requests and answers each one's status. */
async function statuses(count: number, clientIp: string | null): Promise<number[]> {
  const answered: number[] = [];
  for (let request = 0; request < count; request += 1) {
    answered.push((await post(clientIp)).status);
  }
  return answered;
}

describe('the GraphQL route’s per-client limit', () => {
  it('answers every request up to the limit as before', async () => {
    expect(await statuses(LIMIT - 1, IP)).toEqual(Array(LIMIT - 1).fill(200));

    const last = await post(IP);

    expect(last.status).toBe(200);
    await expect(last.json()).resolves.toEqual({ data: { __typename: 'Query' } });
  });

  it('answers the request over the limit 429 with the seconds to wait in Retry-After', async () => {
    await statuses(LIMIT, IP);

    const over = await post(IP);

    expect(over.status).toBe(429);
    const retryAfter = Number(over.headers.get('retry-after'));
    expect(Number.isInteger(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(WINDOW_MS / 1000);
  });

  it('answers the address again once the 10 seconds have passed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'));
    await statuses(LIMIT, IP);
    // Why it could have been refused: the address is over the limit inside the window.
    expect((await post(IP)).status).toBe(429);

    vi.setSystemTime(new Date('2026-12-09T12:00:00Z').getTime() + WINDOW_MS + 1);

    expect((await post(IP)).status).toBe(200);
  });

  it('counts each client address on its own', async () => {
    await statuses(LIMIT, IP);

    expect((await post(OTHER_IP)).status).toBe(200);
    // Why the other address passing proves the split: this one is still over.
    expect((await post(IP)).status).toBe(429);
  });

  it('never counts a request with no client address', async () => {
    expect(await statuses(LIMIT + 5, null)).toEqual(Array(LIMIT + 5).fill(200));
    expect(await sql`select id from support_send_counts`).toEqual([]);

    // Why the table could have held a row: a request with an address writes one.
    await post(IP);
    expect(await sql`select id from support_send_counts`).toHaveLength(1);
  });
});
