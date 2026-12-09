import { describe, expect, it } from 'vitest';
import { socialSignInTarget } from '@/lib/sign-in';
import { importAuth } from '../support/auth-module';
import { PROVIDER_CREDENTIALS } from '../support/oauth';
import type { AuthInstance } from '../support/types';

// With `DEV_EXTRA_ORIGIN` set, `next dev` answers at localhost and at the extra origin's host, on whichever port it
// runs, and a sign-in asks the provider to return to the address it started at (claude-docs/auth/config.md, "Base URL").
// Tailscale `serve` ends TLS and proxies plain http, so a request from the tailnet reaches the server with an http URL
// and only its Host header naming the tailnet address; whether it adds x-forwarded-* headers is not relied on.
// The sign-in start writes its state row, hence the db project.

// Invented: `.ts.net` is Tailscale's suffix, `example` keeps it out of any real tailnet.
const TAILNET = 'host.example.ts.net';
const EXTRA = `https://${TAILNET}:8001`;

async function devServer(port: string): Promise<AuthInstance> {
  return importAuth({
    ...PROVIDER_CREDENTIALS,
    NODE_ENV: 'development',
    DEV_EXTRA_ORIGIN: EXTRA,
    PORT: port,
  });
}

// The `redirect_uri` the Discord URL carries, for a sign-in the browser starts at `origin`, reaching the server as
// `host`. A refusal fails here with Better Auth's answer.
async function discordReturnAddress(
  auth: AuthInstance,
  {
    host,
    origin,
    headers = {},
  }: { host: string; origin: string; headers?: Record<string, string> },
): Promise<string | null> {
  const response = await auth.handler(
    new Request(`http://${host}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', host, origin, ...headers },
      body: JSON.stringify({ provider: 'discord', ...socialSignInTarget(undefined) }),
    }),
  );
  expect(response.status, await response.clone().text()).toBe(200);
  const { url } = (await response.json()) as { url: string };
  expect(new URL(url).origin).toBe('https://discord.com');
  return new URL(url).searchParams.get('redirect_uri');
}

describe('a Discord sign-in under next dev with DEV_EXTRA_ORIGIN set', () => {
  it.each(['8000', '8001'])(
    'started at localhost:%s returns to localhost on that port, over http',
    async (port) => {
      const auth = await devServer(port);

      expect(
        await discordReturnAddress(auth, {
          host: `localhost:${port}`,
          origin: `http://localhost:${port}`,
        }),
      ).toBe(`http://localhost:${port}/api/auth/callback/discord`);
    },
  );

  it.each(['8000', '8001'])(
    'started at the tailnet address on port %s returns there, over https',
    async (port) => {
      const auth = await devServer(port);

      expect(
        await discordReturnAddress(auth, {
          host: `${TAILNET}:${port}`,
          origin: `https://${TAILNET}:${port}`,
        }),
      ).toBe(`https://${TAILNET}:${port}/api/auth/callback/discord`);
    },
  );

  // One server holds both addresses at once, so its base URL is chosen per request and not at start-up.
  it('serves both addresses from one server, each sign-in to its own', async () => {
    const auth = await devServer('8001');

    const local = { host: 'localhost:8001', origin: 'http://localhost:8001' };
    const tailnet = { host: `${TAILNET}:8001`, origin: EXTRA };

    expect(await discordReturnAddress(auth, local)).toBe(
      'http://localhost:8001/api/auth/callback/discord',
    );
    expect(await discordReturnAddress(auth, tailnet)).toBe(`${EXTRA}/api/auth/callback/discord`);
    expect(await discordReturnAddress(auth, local)).toBe(
      'http://localhost:8001/api/auth/callback/discord',
    );
  });

  // The allowlist is what keeps a Host header from being reflected into the redirect_uri.
  it.each([
    { kind: 'an unrelated host', host: 'evil.example:8001' },
    { kind: 'another tailnet machine', host: 'other.example.ts.net:8001' },
    { kind: 'a host that ends in the tailnet name', host: `evil${TAILNET}:8001` },
    { kind: 'a host that starts with the tailnet name', host: `${TAILNET}.evil.example:8001` },
  ])('gives $kind localhost instead', async ({ host }) => {
    const auth = await devServer('8001');
    // Precondition: the tailnet address itself is honoured on this server, so falling back is the allowlist's doing.
    expect(await discordReturnAddress(auth, { host: `${TAILNET}:8001`, origin: EXTRA })).toBe(
      `${EXTRA}/api/auth/callback/discord`,
    );

    expect(await discordReturnAddress(auth, { host, origin: 'http://localhost:8001' })).toBe(
      'http://localhost:8001/api/auth/callback/discord',
    );
  });

  it('ignores forwarded headers that name the tailnet or https on a localhost request', async () => {
    const auth = await devServer('8000');

    expect(
      await discordReturnAddress(auth, {
        host: 'localhost:8000',
        origin: 'http://localhost:8000',
        headers: { 'x-forwarded-host': `${TAILNET}:8000`, 'x-forwarded-proto': 'https' },
      }),
    ).toBe('http://localhost:8000/api/auth/callback/discord');
    expect(
      await discordReturnAddress(auth, {
        host: 'localhost:8000',
        origin: 'http://localhost:8000',
        headers: { 'x-forwarded-host': 'evil.example:8000' },
      }),
    ).toBe('http://localhost:8000/api/auth/callback/discord');
  });

  it('keeps https for the tailnet address when a forwarded header says http', async () => {
    const auth = await devServer('8001');

    expect(
      await discordReturnAddress(auth, {
        host: `${TAILNET}:8001`,
        origin: EXTRA,
        headers: { 'x-forwarded-proto': 'http' },
      }),
    ).toBe(`${EXTRA}/api/auth/callback/discord`);
  });
});
