import { describe, expect, it } from 'vitest';
import type postgres from 'postgres';
import { saveDocumentDraft } from '@/modules/documents';
import { DOCUMENT_BODY_MAX_LENGTH } from '@/modules/documents/validation/limits';
import { E, asUser } from '../../../support/as-user';
import { useTestDatabase } from '../../../support/db/database';
import { insertDocument, insertDocumentVersion } from '../../../support/db/insert-document';
import { expectRefusedAt, refusalOf, textOf } from '../../../support/input-caps';

// The draft body is the one document field with no schema: the service takes it as it comes.

let sql: postgres.Sql;
useTestDatabase((client) => {
  sql = client;
});

/** A live document with a published version and no draft open, so a keeper's save opens one. */
async function documentToEdit(key: string) {
  const id = await insertDocument(sql, { key }, E.id);
  await insertDocumentVersion(sql, id, { number: 1 }, E.id);
  return id;
}

describe('saveDocumentDraft', () => {
  it('refuses a body over the document cap, and opens a draft of one at it', async () => {
    await sql`truncate documents cascade`;
    const [atCap, overCap] = [await documentToEdit('privacy'), await documentToEdit('disclaimer')];
    const save = (documentId: string, length: number) =>
      saveDocumentDraft(asUser(E), documentId, {
        title: 'Testwort Disclaimer',
        lede: 'What the fixture says.',
        body: textOf(length),
        expectedRevision: null,
      });

    expect(await refusalOf(save(atCap, DOCUMENT_BODY_MAX_LENGTH))).toBeUndefined();
    await expectRefusedAt(save(overCap, DOCUMENT_BODY_MAX_LENGTH + 1), ['body']);
  });
});
