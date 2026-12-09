import type postgres from 'postgres';
import { FIXTURE_USERS } from '@/db/seed/standard';
import { addressCountKey } from '@/lib/send-count-key';
import type { SupportTimeoutFixture } from './types';

export async function insertSupportTimeout(
  sql: postgres.Sql,
  userId: string | null,
  { endsIn = null, lifted = false, address }: SupportTimeoutFixture = {},
): Promise<string> {
  const keeper = FIXTURE_USERS.E.id;
  const [row] = await sql`
    insert into support_timeouts (user_id, address_key, until, note, lifted_at, created_by, updated_by)
    values (${userId}, ${address === undefined ? null : addressCountKey(address)},
      ${endsIn === null ? null : sql`now() + ${endsIn}::interval`}, 'Fixture time-out note',
      ${lifted ? sql`now()` : null}, ${keeper}, ${keeper})
    returning id`;
  return row!.id as string;
}
