import { describe, expect, it } from 'vitest';

import { CleanRefused, assertNotProduction } from '../../scripts/clear-sign-in-rows';

// The clean compares Neon endpoint ids: the first label of the host, without the `-pooler` suffix, as migrate.yml
// reads one. Pooled and direct addresses of one branch differ only there, and the role, password and database
// name say nothing about which branch an address reaches. `.invalid` hosts never resolve.

const PRODUCTION_DIRECT =
  'postgresql://main_owner:np_Main5@ep-testwort-main-a1b2c3.us-east-2.aws.neon.invalid/neondb?sslmode=require';
const PRODUCTION_POOLED =
  'postgresql://main_owner:np_Main5@ep-testwort-main-a1b2c3-pooler.us-east-2.aws.neon.invalid/neondb?sslmode=require';
const STAGING_DIRECT =
  'postgresql://staging_owner:np_Staging7@ep-testwort-staging-d4e5f6.us-east-2.aws.neon.invalid/neondb';
const STAGING_POOLED =
  'postgresql://staging_owner:np_Staging7@ep-testwort-staging-d4e5f6-pooler.us-east-2.aws.neon.invalid/neondb';

describe('assertNotProduction', () => {
  it.each([
    ['direct, production direct', PRODUCTION_DIRECT, PRODUCTION_DIRECT],
    ['pooled, production direct', PRODUCTION_POOLED, PRODUCTION_DIRECT],
    ['direct, production pooled', PRODUCTION_DIRECT, PRODUCTION_POOLED],
    [
      'under another role, password and database',
      'postgresql://other_role:np_Other3@ep-testwort-main-a1b2c3.us-east-2.aws.neon.invalid/otherdb',
      PRODUCTION_POOLED,
    ],
    [
      'in capitals',
      'postgresql://main_owner:np_Main5@EP-TESTWORT-MAIN-A1B2C3.us-east-2.aws.neon.invalid/neondb',
      PRODUCTION_DIRECT,
    ],
  ])('refuses production’s endpoint: %s', (_name, target, production) => {
    expect(() => assertNotProduction(target, production)).toThrow(CleanRefused);
  });

  it.each([
    ['direct', STAGING_DIRECT],
    ['pooled', STAGING_POOLED],
    [
      'whose id only starts with production’s',
      'postgresql://main_owner:np_Main5@ep-testwort-main-a1b2c3x.us-east-2.aws.neon.invalid/neondb',
    ],
  ])('lets another endpoint through: %s', (_name, target) => {
    expect(() => assertNotProduction(target, PRODUCTION_POOLED)).not.toThrow();
    expect(() => assertNotProduction(target, PRODUCTION_DIRECT)).not.toThrow();
  });

  it.each([
    ['unset', undefined],
    ['empty', ''],
    ['unreadable', 'not an address'],
  ])(
    'refuses when production’s address is %s, since nothing can be compared',
    (_name, production) => {
      expect(() => assertNotProduction(STAGING_DIRECT, production)).toThrow(CleanRefused);
    },
  );

  it('refuses a target address it cannot read', () => {
    expect(() => assertNotProduction('not an address', PRODUCTION_DIRECT)).toThrow(CleanRefused);
  });

  it('names no password in its refusal', () => {
    let refusal: unknown;
    try {
      assertNotProduction(PRODUCTION_POOLED, PRODUCTION_DIRECT);
    } catch (error) {
      refusal = error;
    }

    // The precondition: it refused, so the message is the refusal's.
    expect(refusal).toBeInstanceOf(CleanRefused);
    expect((refusal as Error).message).not.toContain('np_Main5');
  });
});
