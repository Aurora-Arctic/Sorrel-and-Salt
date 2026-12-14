import { afterEach, describe, expect, it, vi } from 'vitest';
import postgres from 'postgres';
import { ValidationError } from '@/lib/errors';
import type { PasswordSetter } from '@/modules/identity';
import { B, asUser } from '../../../support/as-user';
import { run as runOperation } from '../../../support/graphql/run';
import { useTestDatabase } from '../../../support/db/database';

const NEW = 'a fresh fixture passphrase';

const SET_PASSWORD = /* GraphQL */ `
  mutation SetPassword($newPassword: String!) {
    setPassword(newPassword: $newPassword)
  }
`;

let sql: ReturnType<typeof postgres>;

useTestDatabase((client) => {
  sql = client;
});

afterEach(async () => {
  await sql`update users set email_verified = true where id = ${B.id}`;
});

async function run(set: PasswordSetter['set'], fresh = true) {
  const setter = vi.fn(set);
  const result = await runOperation(
    asUser(B),
    SET_PASSWORD,
    { newPassword: NEW },
    { passwords: { set: setter, sessionIsFresh: async () => fresh } },
  );
  return { result, setter };
}

describe('the setPassword mutation', () => {
  it('hands the setter the new password and answers true', async () => {
    const { result, setter } = await run(async () => {});

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({ setPassword: true });
    expect(setter).toHaveBeenCalledExactlyOnceWith(NEW);
  });

  it("answers the setter's refusal as VALIDATION on `newPassword`", async () => {
    const { result } = await run(async () => {
      throw new ValidationError([
        { path: ['newPassword'], message: 'Use at least 15 characters.' },
      ]);
    });

    expect(result.data).toBeNull();
    expect(result.errors?.[0]).toMatchObject({
      path: ['setPassword'],
      extensions: { code: 'VALIDATION', fieldErrors: [{ path: ['newPassword'] }] },
    });
  });

  // Why it could have been set: the first test, the same session and setter, reaches the setter once verified.
  it('refuses an account whose address is not yet verified, setting nothing', async () => {
    await sql`update users set email_verified = false where id = ${B.id}`;

    const { result, setter } = await run(async () => {});

    expect(result.errors?.[0]).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(setter).not.toHaveBeenCalled();
  });

  // Why it could have been set: the first test, the same account and setter, reaches the setter from a fresh session.
  // A code of its own, apart from the unverified refusal's FORBIDDEN above, so the page can open the check.
  it('refuses a session that is not fresh as SESSION_NOT_FRESH, and sets nothing', async () => {
    const { result, setter } = await run(async () => {}, false);

    expect(result.data).toBeNull();
    expect(result.errors?.[0]).toMatchObject({
      path: ['setPassword'],
      extensions: { code: 'SESSION_NOT_FRESH' },
    });
    expect(setter).not.toHaveBeenCalled();
  });
});
