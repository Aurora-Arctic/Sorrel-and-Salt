import type postgres from 'postgres';
import type { SupportRequestFixture, SupportReplyFixture } from './types';

export async function insertSupportRequest(
  sql: postgres.Sql,
  {
    createdBy,
    senderEmail = null,
    subject = 'The Testwort jar will not open',
    status = 'open',
  }: SupportRequestFixture,
): Promise<string> {
  const [row] = await sql`
    insert into support_requests (about, subject, message, path, status, sender_email, created_by, updated_by)
    values ('account', ${subject}, 'It sticks at the lid.', '/support', ${status}, ${senderEmail},
      ${createdBy}, ${createdBy})
    returning id`;
  return row!.id as string;
}

export async function insertSupportReply(
  sql: postgres.Sql,
  requestId: string,
  { role, createdBy, body, visibility = 'public' }: SupportReplyFixture,
): Promise<string> {
  const [row] = await sql`
    insert into support_replies (request_id, body, author_role, visibility, created_by, updated_by)
    values (${requestId}, ${body}, ${role}, ${visibility}, ${createdBy}, ${createdBy})
    returning id`;
  return row!.id as string;
}
