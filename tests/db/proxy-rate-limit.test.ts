import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type postgres from 'postgres';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { NextRequest } from 'next/server';
import { ORIGIN } from '../support/constants';
import { useTestDatabase } from '../support/db/database';

// The page loads the proxy limits: the compendium page and the help search page, 30 loads per client address in 10
// seconds each, the next answered 429; a compendium entry page is not counted (claude-docs/auth/rate-limiting.md).
// A page cannot answer 429, so the proxy does.

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

// The proxy reads the deleted-entry list before an entry page; answered here, so no request leaves the test.
const server = setupServer(
  http.get(`${ORIGIN}/api/compendium/deleted-slugs`, () => HttpResponse.json([])),
);
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());

const { proxy } = await import('@/proxy');

beforeEach(async () => {
  await sql`truncate support_send_counts`;
});
afterEach(() => {
  vi.useRealTimers();
});

const IP = '203.0.113.50';
const OTHER_IP = '198.51.100.50';
const LIMIT = 30;
const WINDOW_MS = 10_000;

const COMPENDIUM = ['/compendium', '/compendium?q=testwort'];
const HELP_SEARCH = ['/help/search', '/help/search?q=jar'];
const ENTRY = '/compendium/ingredients/testwort';

/** One load of `path` from `clientIp` through Vercel's header, or from no address at all. */
const load = (path: string, clientIp: string | null) =>
  proxy(
    new NextRequest(`${ORIGIN}${path}`, {
      headers: clientIp ? { 'x-vercel-forwarded-for': clientIp } : {},
    }),
  );

/** Loads `count` times, taking turns through `paths`, and answers each load's status. */
async function statuses(paths: string[], count: number, clientIp: string | null) {
  const answered: number[] = [];
  for (let request = 0; request < count; request += 1) {
    answered.push((await load(paths[request % paths.length], clientIp)).status);
  }
  return answered;
}

describe.each([
  ['the compendium page', COMPENDIUM],
  ['the help search page', HELP_SEARCH],
])('%s’s per-client limit', (_page, paths) => {
  it('passes every load up to the limit, a search included, on to the page', async () => {
    const answered = await statuses(paths, LIMIT, IP);

    expect(answered).toEqual(Array(LIMIT).fill(200));
  });

  it('answers the load over the limit 429', async () => {
    await statuses(paths, LIMIT, IP);

    expect((await load(paths[0], IP)).status).toBe(429);
  });

  it('passes the address again once the 10 seconds have passed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'));
    await statuses(paths, LIMIT, IP);
    // Why it could have been refused: the address is over the limit inside the window.
    expect((await load(paths[0], IP)).status).toBe(429);

    vi.setSystemTime(new Date('2026-12-09T12:00:00Z').getTime() + WINDOW_MS + 1);

    expect((await load(paths[0], IP)).status).toBe(200);
  });

  it('counts each client address on its own', async () => {
    await statuses(paths, LIMIT, IP);

    expect((await load(paths[0], OTHER_IP)).status).toBe(200);
    // Why the other address passing proves the split: this one is still over.
    expect((await load(paths[0], IP)).status).toBe(429);
  });

  it('never counts a load with no client address', async () => {
    expect(await statuses(paths, LIMIT + 5, null)).toEqual(Array(LIMIT + 5).fill(200));
    expect(await sql`select id from support_send_counts`).toEqual([]);

    // Why the table could have held a row: a load with an address writes one.
    await load(paths[0], IP);
    expect(await sql`select id from support_send_counts`).toHaveLength(1);
  });
});

describe('the two pages’ counts', () => {
  it('are kept apart: a full count on the compendium page leaves the help search page open, and the other way round', async () => {
    await statuses(COMPENDIUM, LIMIT, IP);
    expect((await load(COMPENDIUM[0], IP)).status).toBe(429);
    expect((await load(HELP_SEARCH[0], IP)).status).toBe(200);

    await statuses(HELP_SEARCH, LIMIT, OTHER_IP);
    expect((await load(HELP_SEARCH[0], OTHER_IP)).status).toBe(429);
    expect((await load(COMPENDIUM[0], OTHER_IP)).status).toBe(200);
  });
});

describe('a compendium entry page', () => {
  it('is not counted, alone or toward the compendium page', async () => {
    expect(await statuses([ENTRY], LIMIT + 5, IP)).toEqual(Array(LIMIT + 5).fill(200));
    expect(await sql`select id from support_send_counts`).toEqual([]);

    // Why the entry loads could have counted toward the page: a full count on the page refuses it.
    expect(await statuses(COMPENDIUM, LIMIT, IP)).toEqual(Array(LIMIT).fill(200));
    expect((await load(COMPENDIUM[0], IP)).status).toBe(429);
  });
});
