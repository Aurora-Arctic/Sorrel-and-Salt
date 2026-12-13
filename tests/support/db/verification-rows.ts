import type { Sql, VerificationRow } from './types';

// The `verifications` table read as a person with database access would read it. A reset row is found by its account,
// never by its identifier, because the identifier is stored in a form a test must not have to know.

/** Every `verifications` row whose value is this account's id, which is how Better Auth ties a reset row to its account. */
export async function verificationRowsOf(sql: Sql, userId: string): Promise<VerificationRow[]> {
  return (await sql`
    select identifier, value, expires_at from verifications where value = ${userId} order by identifier
  `) as unknown as VerificationRow[];
}

/** Deletes the verification rows of every account whose address ends in `domain`, whatever form their identifiers take. */
export async function deleteVerificationsOf(sql: Sql, domain: string): Promise<void> {
  await sql`
    delete from verifications where value in (select id::text from users where email like ${`%${domain}`})
  `;
}

/** Whether any column of any `verifications` row holds `text`. */
export async function verificationsHold(sql: Sql, text: string): Promise<boolean> {
  const [{ held }] = await sql`
    select exists (select 1 from verifications v where position(${text} in v::text) > 0) as held
  `;
  return held as boolean;
}
