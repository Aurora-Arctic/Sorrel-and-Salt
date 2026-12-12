import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import postgres from 'postgres';
import { E, asUser } from '../support/as-user';
import { importAuth } from '../support/auth-module';
import { useTestDatabase } from '../support/db/database';
import { insertHelpArticle } from '../support/db/insert-help-article';
import { insertPasskey } from '../support/db/insert-passkey';
import { asManualFix } from '../support/db/privileges';
import { sessionCookieFor } from '../support/db/session-cookie';
import { run } from '../support/graphql/run';
import type { AuthInstance } from '../support/types';

// A staff account with no second step is refused the staff areas (claude-docs/auth/two-factor.md, "Staff need a second step").
// The auth import loads its own copy of the errors, so the tests compare names, not classes.

let sql: ReturnType<typeof postgres>;

useTestDatabase((client) => {
  sql = client;
});

let auth: AuthInstance;
let requestSession: typeof import('@/lib/request-session');
let identity: typeof import('@/modules/identity');

const KEEPER = '00000000-0000-0000-0000-0000000005f1';
const CURATOR = '00000000-0000-0000-0000-0000000005f2';
const NEWCOMER = '00000000-0000-0000-0000-0000000005f3';

const STAFF_ARTICLE = /* GraphQL */ `
  query ($slug: String!) {
    staffHelpArticle(slug: $slug) {
      slug
      audience
    }
  }
`;
// The needs-review filter is a curator-only read.
const NEEDS_REVIEW = /* GraphQL */ `
  query {
    compendium(reviewed: false, first: 1) {
      totalCount
    }
  }
`;

const STAFF_SLUG = 'testwort-second-step-notes';

beforeAll(async () => {
  auth = await importAuth({});
  requestSession = await import('@/lib/request-session');
  identity = await import('@/modules/identity');
});

beforeEach(async () => {
  await sql`truncate user_privilege_changes`;
  await sql`delete from passkeys where user_id in ${sql([KEEPER, CURATOR, NEWCOMER])}`;
  await sql`delete from sessions where user_id in ${sql([KEEPER, CURATOR, NEWCOMER])}`;
  await sql`delete from users where id in ${sql([KEEPER, CURATOR, NEWCOMER])}`;
  await asManualFix(
    sql,
    (tx) => tx`
      insert into users (id, name, email, email_verified, role, can_create_workspace, two_factor_enabled, created_by, updated_by)
      values
        (${KEEPER}, 'Keeper Testwort', 'keeper@second-factor.test', true, 'admin', true, false, ${KEEPER}, ${KEEPER}),
        (${CURATOR}, 'Curator Testwort', 'curator@second-factor.test', true, 'curator', true, false, ${CURATOR}, ${CURATOR}),
        (${NEWCOMER}, 'Newcomer Testwort', 'newcomer@second-factor.test', true, 'user', false, false, ${NEWCOMER}, ${NEWCOMER})
    `,
  );
  await sql`delete from help_articles where slug = ${STAFF_SLUG}`;
  await insertHelpArticle(
    sql,
    { title: 'Testwort Second Step Notes', slug: STAFF_SLUG, audience: 'staff' },
    E.id,
  );
});

const sessionOf = async (userId: string) =>
  requestSession.sessionFromHeaders(
    new Headers({ cookie: await sessionCookieFor(sql, auth, userId) }),
  );

const refusalOf = (check: () => unknown): unknown => {
  try {
    check();
  } catch (error) {
    return error;
  }
  throw new Error('the check admitted the session');
};

const setTwoFactor = (userId: string, on: boolean) =>
  sql`update users set two_factor_enabled = ${on} where id = ${userId}`;

describe('a staff account without a second factor', () => {
  it('reads a keeper as a user waiting on a second factor, refused by both staff checks', async () => {
    const [row] = await sql`
      select role, email_verified, two_factor_enabled,
             (select count(*)::int from passkeys where user_id = users.id) as passkeys
      from users where id = ${KEEPER}`;
    expect(row).toEqual({
      role: 'admin',
      email_verified: true,
      two_factor_enabled: false,
      passkeys: 0,
    });

    const session = await sessionOf(KEEPER);

    expect(session).toEqual({ userId: KEEPER, role: 'user', awaitingSecondFactor: 'admin' });
    expect(refusalOf(() => identity.assertSiteAdmin(session!))).toMatchObject({
      name: 'SecondFactorRequired',
    });
    expect(refusalOf(() => identity.assertCurator(session!))).toMatchObject({
      name: 'SecondFactorRequired',
    });
  });

  it('reads a curator as a user waiting on a second factor, refused by the curator check', async () => {
    const session = await sessionOf(CURATOR);

    expect(session).toEqual({ userId: CURATOR, role: 'user', awaitingSecondFactor: 'curator' });
    expect(refusalOf(() => identity.assertCurator(session!))).toMatchObject({
      name: 'SecondFactorRequired',
    });
  });

  it('admits the keeper once two-factor is on, on the same kind of cookie', async () => {
    await setTwoFactor(KEEPER, true);

    const session = await sessionOf(KEEPER);

    expect(session).toEqual({ userId: KEEPER, role: 'admin' });
    expect(() => identity.assertSiteAdmin(session!)).not.toThrow();
  });

  it('admits the keeper while a passkey is held, and gates them again once it is removed', async () => {
    const passkey = await insertPasskey(sql, KEEPER);

    const holding = await sessionOf(KEEPER);
    expect(holding).toEqual({ userId: KEEPER, role: 'admin' });
    expect(() => identity.assertSiteAdmin(holding!)).not.toThrow();

    await sql`delete from passkeys where id = ${passkey}`;

    const removed = await sessionOf(KEEPER);
    expect(removed).toEqual({ userId: KEEPER, role: 'user', awaitingSecondFactor: 'admin' });
  });

  it('leaves an account with no staff role unmarked', async () => {
    await expect(sessionOf(NEWCOMER)).resolves.toEqual({ userId: NEWCOMER, role: 'user' });
  });
});

describe('a staff read by direct slug over GraphQL', () => {
  it('lets a curator without a second factor read a staff article', async () => {
    const [row] = await sql`select role, two_factor_enabled from users where id = ${CURATOR}`;
    expect(row).toEqual({ role: 'curator', two_factor_enabled: false });

    const read = await run<{ staffHelpArticle: { slug: string; audience: string } }>(
      await sessionOf(CURATOR),
      STAFF_ARTICLE,
      { slug: STAFF_SLUG },
    );

    expect(read.errors).toBeUndefined();
    expect(read.data?.staffHelpArticle).toEqual({ slug: STAFF_SLUG, audience: 'staff' });
  });

  it('answers a curator-only read SECOND_FACTOR_REQUIRED without a second factor, and the data once two-factor is on', async () => {
    const refused = await run(await sessionOf(CURATOR), NEEDS_REVIEW, {});

    expect(refused.errors?.[0]?.extensions?.code).toBe('SECOND_FACTOR_REQUIRED');

    // The control: with two-factor on, the same call reads.
    await setTwoFactor(CURATOR, true);
    const admitted = await run<{ compendium: { totalCount: number } }>(
      await sessionOf(CURATOR),
      NEEDS_REVIEW,
      {},
    );

    expect(admitted.errors).toBeUndefined();
    expect(typeof admitted.data?.compendium.totalCount).toBe('number');
  });

  it('still answers a user who holds no staff role FORBIDDEN', async () => {
    const result = await run(await sessionOf(NEWCOMER), STAFF_ARTICLE, { slug: STAFF_SLUG });

    expect(result.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
  });
});

// The gate applies on the way in, never at the grant.
describe('granting a staff role', () => {
  it.each(['admin', 'curator'] as const)(
    'makes an account without a second factor %s, as before',
    async (role) => {
      await identity.setUserRole(asUser(E), NEWCOMER, role);

      const [row] = await sql`select role, two_factor_enabled from users where id = ${NEWCOMER}`;
      expect(row).toEqual({ role, two_factor_enabled: false });
    },
  );
});
