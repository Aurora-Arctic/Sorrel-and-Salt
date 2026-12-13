import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { REQUEST_BODY_MAX_BYTES } from '@/graphql/limits';
import { WARM_IMPORT_TIMEOUT } from '../../../support/warm-import';
import { sessionStateFromHeaders } from '../../../support/request-session';

const ENDPOINT = 'https://sorrelandsalt.com/api/graphql';

vi.mock('@/lib/request-session', () => import('../../../support/request-session'));

// A one-field schema, so the size of the body is the only thing a request varies in.
vi.mock('@/graphql/schema', async () => {
  const { createBuilder } = await import('@/graphql/builder');
  const scratch = createBuilder();
  scratch.queryType({ fields: (t) => ({ ok: t.boolean({ resolve: () => true }) }) });
  return { schema: scratch.toSchema() };
});

let POST: (typeof import('@/app/api/graphql/route'))['POST'];

beforeAll(async () => {
  vi.stubEnv('NODE_ENV', 'production');
  sessionStateFromHeaders.mockResolvedValue({
    session: null,
    emailVerified: false,
    termsAgreed: false,
    sessionFresh: false,
  });
  ({ POST } = await import('@/app/api/graphql/route'));
}, WARM_IMPORT_TIMEOUT);
afterAll(() => vi.unstubAllEnvs());

/** A JSON request of exactly `bytes` bytes, padded in an extension the server ignores. */
function bodyOf(bytes: number) {
  const empty = JSON.stringify({ query: '{ ok }', extensions: { pad: '' } });
  return JSON.stringify({
    query: '{ ok }',
    extensions: { pad: 'a'.repeat(bytes - empty.length) },
  });
}

const post = (body: string) =>
  POST(
    new Request(ENDPOINT, {
      method: 'POST',
      headers: {
        host: 'sorrelandsalt.com',
        origin: 'https://sorrelandsalt.com',
        'content-type': 'application/json',
      },
      body,
    }),
  );

describe('the size of a GraphQL request', () => {
  it('reads a body at the limit', async () => {
    const body = bodyOf(REQUEST_BODY_MAX_BYTES);
    expect(new TextEncoder().encode(body).length).toBe(REQUEST_BODY_MAX_BYTES);

    const response = await post(body);

    expect(response.status).not.toBe(413);
  });

  it('refuses a body one byte over the limit as too large', async () => {
    const response = await post(bodyOf(REQUEST_BODY_MAX_BYTES + 1));

    expect(response.status).toBe(413);
  });
});
