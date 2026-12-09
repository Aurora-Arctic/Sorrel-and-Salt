import { describe, expect, it } from 'vitest';
import { devExtraOrigin } from '@/lib/dev-origin';

// Invented hosts: `.ts.net` is Tailscale's suffix, `example` keeps each one out of any real tailnet.
const ORIGIN_8001 = 'https://host.example.ts.net:8001';

const dev = (value: string | undefined) => ({ NODE_ENV: 'development', DEV_EXTRA_ORIGIN: value });

describe('devExtraOrigin under next dev', () => {
  it.each([
    { value: ORIGIN_8001, origin: ORIGIN_8001 },
    { value: 'https://host.example.ts.net', origin: 'https://host.example.ts.net' },
    { value: 'http://box.example.ts.net:8000', origin: 'http://box.example.ts.net:8000' },
    { value: `${ORIGIN_8001}/`, origin: ORIGIN_8001 },
  ])('reads $value as the origin $origin', ({ value, origin }) => {
    expect(devExtraOrigin(dev(value))).toBe(origin);
  });

  it.each([undefined, ''])('is undefined when the variable is %j', (value) => {
    expect(devExtraOrigin(dev(value))).toBeUndefined();
  });

  it.each([
    { kind: 'a path', value: `${ORIGIN_8001}/coven/testwort` },
    { kind: 'a query', value: `${ORIGIN_8001}/?next=1` },
    { kind: 'a fragment', value: `${ORIGIN_8001}/#top` },
    { kind: 'credentials', value: 'https://someone:pw@host.example.ts.net:8001' },
    { kind: 'another scheme', value: 'ftp://host.example.ts.net:8001' },
    { kind: 'no scheme', value: 'host.example.ts.net:8001' },
    { kind: 'garbage', value: 'not an origin' },
  ])('refuses $kind, naming the variable', ({ value }) => {
    expect(() => devExtraOrigin(dev(value))).toThrow(/DEV_EXTRA_ORIGIN/);
  });
});

describe('devExtraOrigin outside next dev', () => {
  it.each(['production', 'test'])('ignores even a malformed value at NODE_ENV=%s', (nodeEnv) => {
    // Precondition: the same values are read, or refused, under next dev.
    expect(devExtraOrigin(dev(ORIGIN_8001))).toBe(ORIGIN_8001);
    expect(() => devExtraOrigin(dev('not an origin'))).toThrow(/DEV_EXTRA_ORIGIN/);

    expect(devExtraOrigin({ NODE_ENV: nodeEnv, DEV_EXTRA_ORIGIN: ORIGIN_8001 })).toBeUndefined();
    expect(
      devExtraOrigin({ NODE_ENV: nodeEnv, DEV_EXTRA_ORIGIN: 'not an origin' }),
    ).toBeUndefined();
  });
});
