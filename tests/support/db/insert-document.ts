import type postgres from 'postgres';
import type { DocumentSeed, DocumentVersionSeed, DocumentMailingSeed } from './types';

export async function insertDocument(
  sql: postgres.Sql,
  {
    key,
    title = 'Fixture Policy',
    lede = 'What the fixture keeps.',
    deleted_at = null,
  }: DocumentSeed,
  author: string,
): Promise<string> {
  const [row] = await sql`
    insert into documents ${sql({ key, title, lede, deleted_at, deleted_by: deleted_at ? author : null, created_by: author, updated_by: author })}
    returning id`;
  return row.id as string;
}

export async function insertDocumentVersion(
  sql: postgres.Sql,
  documentId: string,
  {
    number,
    title,
    lede,
    body = `## Fixture Section ${number}\n\nFixture text of version ${number}.`,
    status = 'published',
    published_at = status === 'published' ? '2026-03-04 00:00:00' : null,
    deleted_at = null,
  }: DocumentVersionSeed,
  author: string,
): Promise<string> {
  const [document] =
    title === undefined || lede === undefined
      ? await sql<
          { title: string; lede: string }[]
        >`select title, lede from documents where id = ${documentId}`
      : [];
  const [row] = await sql`
    insert into document_versions ${sql({
      document_id: documentId,
      number,
      title: title ?? document!.title,
      lede: lede ?? document!.lede,
      body,
      status,
      published_at,
      deleted_at,
      deleted_by: deleted_at ? author : null,
      created_by: author,
      updated_by: author,
    })}
    returning id`;
  return row.id as string;
}

// No version or summary of its own, as a mailing written since the items table leaves it.
export async function insertDocumentMailing(
  sql: postgres.Sql,
  { items, status = 'sending', recipient_count = 0, startedSecondsAgo = 0 }: DocumentMailingSeed,
  author: string,
): Promise<string> {
  const [row] = await sql`
    insert into document_mailings (status, recipient_count, finished_at, created_at, created_by, updated_by)
    values (${status}, ${recipient_count}, ${status === 'sent' ? sql`now()` : null},
      now() - make_interval(secs => ${startedSecondsAgo}), ${author}, ${author})
    returning id`;
  if (items.length > 0) {
    await sql`
      insert into document_mailing_items ${sql(
        items.map(({ versionId, summary = 'Fixture clause added.' }) => ({
          mailing_id: row.id as string,
          document_version_id: versionId,
          summary,
          created_by: author,
          updated_by: author,
        })),
      )}`;
  }
  return row.id as string;
}
