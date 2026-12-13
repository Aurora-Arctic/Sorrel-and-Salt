import type postgres from 'postgres';
import type { CardAttemptFixture } from './types';

export async function insertCardAttempt(
  sql: postgres.Sql,
  attempt: CardAttemptFixture,
  author: string,
): Promise<string> {
  const { invitationId, userId, reason = 'revoked', attempts = 1, deleted = false } = attempt;
  return sql.begin(async (tx) => {
    await tx`select set_config('app.current_user_id', ${author}, true)`;
    const [row] = await tx`
      insert into card_invitation_attempts ${tx({
        invitation_id: invitationId,
        user_id: userId,
        reason,
        attempts,
        created_by: author,
        updated_by: author,
        ...(deleted ? { deleted_at: new Date(), deleted_by: author } : {}),
      })}
      returning id
    `;
    return row.id as string;
  });
}
