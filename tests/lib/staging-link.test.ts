import { describe, expect, it } from 'vitest';
import { stagingUserHref } from '@/lib/staging-link';

// On production a keeper's user panel links to the same user's panel on staging, whose copy keeps
// every user's id; anywhere else, or with staging's origin unnamed, there is no link
// (claude-docs/auth/impersonation.md).

const ID = '7a2b3c4d-5e6f-4a1b-9c8d-7e6f5a4b3c2d';
const STAGING = 'https://staging.fixture.test';
const PRODUCTION = { VERCEL_ENV: 'production', NODE_ENV: 'production', STAGING_ORIGIN: STAGING };

describe('stagingUserHref', () => {
  it("gives the user's panel on staging's Keepers → Users page on production with the origin set", () => {
    expect(stagingUserHref(ID, PRODUCTION)).toBe(`${STAGING}/keepers/users?user=${ID}`);
  });

  // Each differs from production in one variable, so the guard on that variable alone refuses it.
  it.each([
    ['staging and previews', { VERCEL_ENV: 'preview' }],
    ['vercel dev', { VERCEL_ENV: 'development', NODE_ENV: 'development' }],
    ['next dev off Vercel', { VERCEL_ENV: undefined, NODE_ENV: 'development' }],
    ['npm start off Vercel', { VERCEL_ENV: undefined }],
    ['a test run', { VERCEL_ENV: undefined, NODE_ENV: 'test' }],
    ['an environment it cannot name', { VERCEL_ENV: 'qa' }],
    ['production with the origin unset', { STAGING_ORIGIN: undefined }],
    ['production with the origin empty', { STAGING_ORIGIN: '' }],
  ])('gives none on %s', (_where, change) => {
    expect(stagingUserHref(ID, PRODUCTION)).toBeDefined();

    expect(stagingUserHref(ID, { ...PRODUCTION, ...change })).toBeUndefined();
  });
});
