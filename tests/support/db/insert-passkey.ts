import { randomUUID } from 'node:crypto';
import type postgres from 'postgres';

/** Its key is a stand-in no browser can sign with. */
export async function insertPasskey(sql: postgres.Sql, userId: string): Promise<string> {
  const credentialId = `cred-${randomUUID()}`;
  const [{ id }] = await sql<{ id: string }[]>`
    insert into passkeys (public_key, user_id, credential_id, counter, device_type, backed_up)
    values (${`key-${credentialId}`}, ${userId}, ${credentialId}, 0, 'singleDevice', false)
    returning id
  `;
  return id;
}
