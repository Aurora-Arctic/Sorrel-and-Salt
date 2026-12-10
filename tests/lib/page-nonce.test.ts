import { describe, expect, it } from 'vitest';
import { nonceFromPolicy } from '@/lib/page-nonce';
import { contentSecurityPolicy } from '@/lib/security-headers';

describe('nonceFromPolicy', () => {
  it('reads back the nonce the page policy was made with', () => {
    expect(nonceFromPolicy(contentSecurityPolicy(false, 'VGVzdHdvcnQ='))).toBe('VGVzdHdvcnQ=');
  });

  it('reads the nonce of script-src only', () => {
    expect(nonceFromPolicy("style-src 'nonce-Other'; script-src 'self' 'nonce-Mine'")).toBe('Mine');
  });

  it.each([null, '', "default-src 'self'", "script-src 'self'"])('finds none in %j', (policy) => {
    expect(nonceFromPolicy(policy)).toBeUndefined();
  });
});
