import { describe, expect, it } from 'vitest';
import { clientAddress } from '@/lib/client-address';

// The one reader of the client address, which the GraphQL route, the proxy and the GraphQL context share
// (claude-docs/auth/rate-limiting.md).

const headers = (values: Record<string, string>) => new Headers(values);

describe('clientAddress', () => {
  it('reads the address Vercel forwards', () => {
    expect(clientAddress(headers({ 'x-vercel-forwarded-for': '203.0.113.7' }))).toBe('203.0.113.7');
  });

  it('reads the first address of a list, trimmed', () => {
    expect(
      clientAddress(headers({ 'x-vercel-forwarded-for': ' 203.0.113.7 , 198.51.100.2' })),
    ).toBe('203.0.113.7');
  });

  it('answers null when the header is absent or empty', () => {
    expect(clientAddress(headers({}))).toBeNull();
    expect(clientAddress(headers({ 'x-vercel-forwarded-for': ' ' }))).toBeNull();
  });

  it('reads no header a client can set past Vercel', () => {
    // Why it could have answered: the same value under Vercel's header is read.
    expect(clientAddress(headers({ 'x-vercel-forwarded-for': '203.0.113.7' }))).not.toBeNull();

    expect(
      clientAddress(headers({ 'x-forwarded-for': '203.0.113.7', 'x-real-ip': '203.0.113.7' })),
    ).toBeNull();
  });
});
