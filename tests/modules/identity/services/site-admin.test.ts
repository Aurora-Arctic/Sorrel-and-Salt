import { describe, expect, it } from 'vitest';
import { Forbidden } from '@/lib/errors';
import { assertCurator, assertSiteAdmin } from '@/modules/identity';
import { E, F, asUser } from '../../../support/as-user';
import { USER_ID } from '../../../support/constants';

// The site role's checks, and the proofs the compendium-tier writes and the people page demand (claude-docs/db/site-admin-proof.md, "The SiteAdmin proof").

describe('assertSiteAdmin', () => {
  it('admits a keeper, with the proof naming them', () => {
    expect(assertSiteAdmin({ userId: USER_ID, role: 'admin' })).toEqual({ userId: USER_ID });
  });

  it('refuses a signed-in user who is not an admin', () => {
    expect(() => assertSiteAdmin({ userId: USER_ID, role: 'user' })).toThrow(Forbidden);
  });

  // A curator curates and reaches no people page, so the admin check
  // refuses them; the curator check below admits the same session.
  it('refuses a curator', () => {
    expect(() => assertSiteAdmin({ userId: USER_ID, role: 'curator' })).toThrow(Forbidden);
  });
});

// The proofs' assignability (a keeper is a curator, a curator is not a keeper) is
// site-admin.type-check.ts.
describe('assertCurator', () => {
  it.each([
    ['a curator', 'curator'],
    ['an admin', 'admin'],
  ] as const)('admits %s, with the proof naming them', (_who, role) => {
    expect(assertCurator({ userId: USER_ID, role })).toEqual({ userId: USER_ID });
  });

  it('refuses a signed-in user who is neither, in the reason given', () => {
    expect(() => assertCurator({ userId: USER_ID, role: 'user' }, 'Not yours to curate')).toThrow(
      new Forbidden('Not yours to curate'),
    );
  });
});

// An unverified account reaches the email page and nothing else, so the site roles are refused on the API as a coven is. The verified
// session of the same user passes, so the refusal is the mark and not the role.
describe('an unverified site role', () => {
  it.each([
    ['assertSiteAdmin, an admin', assertSiteAdmin, E],
    ['assertCurator, an admin', assertCurator, E],
    ['assertCurator, a curator', assertCurator, F],
  ] as const)('%s is refused, and admitted once verified', (_name, check, user) => {
    const verified = asUser(user);
    expect(() => check(verified)).not.toThrow();
    expect(() => check({ ...verified, emailUnverified: true })).toThrow(Forbidden);
  });
});

function refusal(check: () => unknown): unknown {
  try {
    check();
  } catch (error) {
    return error;
  }
  throw new Error('the check admitted the session');
}

describe('a staff session waiting on a second factor', () => {
  it.each([
    [
      'assertSiteAdmin',
      'a keeper',
      () => assertSiteAdmin({ userId: USER_ID, role: 'user', awaitingSecondFactor: 'admin' }),
    ],
    [
      'assertCurator',
      'a keeper',
      () => assertCurator({ userId: USER_ID, role: 'user', awaitingSecondFactor: 'admin' }),
    ],
    [
      'assertCurator',
      'a curator',
      () => assertCurator({ userId: USER_ID, role: 'user', awaitingSecondFactor: 'curator' }),
    ],
  ] as const)(
    '%s refuses %s with SecondFactorRequired, a kind of Forbidden',
    (_check, _who, check) => {
      const error = refusal(check);

      expect(error).toBeInstanceOf(Forbidden);
      expect(error).toMatchObject({ name: 'SecondFactorRequired' });
    },
  );

  // A second step would not make a curator a keeper.
  it('assertSiteAdmin refuses a curator waiting on a second factor with a plain Forbidden', () => {
    const error = refusal(() =>
      assertSiteAdmin({ userId: USER_ID, role: 'user', awaitingSecondFactor: 'curator' }),
    );

    expect(error).toBeInstanceOf(Forbidden);
    expect(error).toMatchObject({ name: 'Forbidden' });
  });

  it('a plain user is still refused with a plain Forbidden', () => {
    expect(refusal(() => assertCurator({ userId: USER_ID, role: 'user' }))).toMatchObject({
      name: 'Forbidden',
    });
  });
});
