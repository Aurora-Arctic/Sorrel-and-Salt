import { afterEach, describe, expect, it, vi } from 'vitest';

// `next dev` loads the config with NODE_ENV=development and a build with NODE_ENV=production; the config reads both
// at load, so each case loads it afresh.
const EXTRA = 'https://host.example.ts.net:8001';
const TODAY = ['sorrel-app', 'devcontainer'];

async function loadConfig(nodeEnv: string, extra: string | undefined) {
  vi.stubEnv('NODE_ENV', nodeEnv);
  vi.stubEnv('DEV_EXTRA_ORIGIN', extra);
  vi.resetModules();
  const { nextConfig } = await import('../next.config');
  return nextConfig;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('allowedDevOrigins', () => {
  it('gains the extra origin’s host under next dev, so a page there hydrates', async () => {
    const config = await loadConfig('development', EXTRA);

    expect(config.allowedDevOrigins).toEqual([...TODAY, 'host.example.ts.net']);
    expect(config.allowedDevOrigins).not.toContain('other.example.ts.net');
  });

  it('is what it is today when the variable is unset', async () => {
    expect((await loadConfig('development', undefined)).allowedDevOrigins).toEqual(TODAY);
    expect((await loadConfig('development', '')).allowedDevOrigins).toEqual(TODAY);
  });

  it('ignores the variable in a production build, even a malformed one', async () => {
    expect((await loadConfig('production', EXTRA)).allowedDevOrigins).toEqual(TODAY);
    expect((await loadConfig('production', 'not an origin')).allowedDevOrigins).toEqual(TODAY);
  });
});

describe('a malformed extra origin under next dev', () => {
  it.each([
    `${EXTRA}/coven/testwort`,
    `${EXTRA}/?next=1`,
    'ftp://host.example.ts.net:8001',
    'not an origin',
  ])('stops the config loading, naming the variable: %s', async (value) => {
    await expect(loadConfig('development', value)).rejects.toThrow(/DEV_EXTRA_ORIGIN/);
  });
});
