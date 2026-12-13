import 'server-only';
import {
  findDocumentByKey,
  findDocumentDraft,
  findCurrentDocumentVersion,
  findOneById,
  withAudit,
} from '@/db/repository';
import { documents } from '../schema/documents';
import { expireDocuments } from '@/lib/documents-cache';
import { NotFound, StaleWrite } from '@/lib/errors';
import type { Session } from '@/lib/session';
import { parseInput } from '@/lib/validation';
import { assertSiteAdmin } from '@/modules/identity';
import { NO_DOCUMENT, NO_DRAFT } from './not-found';
import type {
  DocumentDraft,
  DocumentForEditing,
  DocumentHeading,
  PublishedDocumentVersion,
} from '../types';
import { DocumentDraftInput, DocumentInput } from '../validation/documents';

// The keeper's editing of the site's documents. Every call is a keeper's alone: a curator curates the compendium and reaches none of it.

function toDraft(row: {
  id: string;
  number: number;
  title: string;
  lede: string;
  body: string;
  revision: number;
}): DocumentDraft {
  return {
    id: row.id,
    number: row.number,
    title: row.title,
    lede: row.lede,
    body: row.body,
    revision: row.revision,
  };
}

function toPublished(row: {
  number: number;
  title: string;
  lede: string;
  body: string;
  publishedAt: Date;
}): PublishedDocumentVersion {
  return {
    number: row.number,
    title: row.title,
    lede: row.lede,
    body: row.body,
    publishedAt: row.publishedAt,
  };
}

/**
 * @throws {Forbidden} the session is not a site keeper.
 * @throws {NotFound} no live document holds the key.
 */
export async function readDocumentForEditing(
  session: Session,
  key: string,
): Promise<DocumentForEditing> {
  const admin = assertSiteAdmin(session);
  const document = await findDocumentByKey(key);
  if (!document) throw new NotFound(NO_DOCUMENT);
  const [version, draft] = await Promise.all([
    findCurrentDocumentVersion(document.id),
    findDocumentDraft(admin, document.id),
  ]);
  return {
    id: document.id,
    key: document.key,
    title: document.title,
    lede: document.lede,
    published: version?.publishedAt
      ? toPublished({ ...version, publishedAt: version.publishedAt })
      : null,
    draft: draft ? toDraft(draft) : null,
  };
}

/**
 * The title, lede and text are one write. With no `expectedRevision` it opens the draft, refusing if one is open; with one it writes only while the draft is at that revision. A draft's title and lede reach no reader until it is published.
 *
 * @throws {Forbidden} not a keeper.
 * @throws {ValidationError} the title or lede is blank, or past its limit.
 * @throws {NotFound} the document is missing or deleted, or a revision was given and no draft is open.
 * @throws {StaleWrite} the draft has moved on, carrying the revision it is at now.
 */
export async function saveDocumentDraft(
  session: Session,
  documentId: string,
  input: { title: string; lede: string; body: string; expectedRevision: number | null },
): Promise<DocumentDraft> {
  const admin = assertSiteAdmin(session);
  const { expectedRevision } = input;
  const { title, lede, body } = parseInput(DocumentDraftInput, input);
  const heading = { title, lede };
  if (expectedRevision === null) {
    const [opened] = await withAudit(session, (write) =>
      write.openDocumentDraft(admin, documentId, body, heading),
    );
    if (opened) return toDraft(opened);
    if (!(await findOneById(documents, documentId))) throw new NotFound(NO_DOCUMENT);
    const open = await findDocumentDraft(admin, documentId);
    if (!open) throw new NotFound(NO_DOCUMENT);
    throw new StaleWrite(open.revision);
  }
  const open = await findDocumentDraft(admin, documentId);
  if (!open) throw new NotFound(NO_DRAFT);
  const [saved] = await withAudit(session, (write) =>
    write.saveDocumentDraft(admin, open.id, expectedRevision, body, heading),
  );
  if (!saved) throw new NotFound(NO_DRAFT);
  return toDraft(saved);
}

/**
 * Copies the version's title and lede onto the document, and empties the cached public reads so the page shows it at once.
 *
 * @throws {Forbidden} the session is not a site keeper.
 * @throws {NotFound} no draft is open.
 * @throws {StaleWrite} the draft has moved on since the editor read it.
 */
export async function publishDocumentDraft(
  session: Session,
  documentId: string,
  input: { expectedRevision: number | null },
): Promise<PublishedDocumentVersion> {
  const admin = assertSiteAdmin(session);
  const open = await findDocumentDraft(admin, documentId);
  if (!open) throw new NotFound(NO_DRAFT);
  const [published] = await withAudit(session, (write) =>
    write.publishDocumentDraft(admin, open.id, input.expectedRevision),
  );
  if (!published?.publishedAt) throw new NotFound(NO_DRAFT);
  expireDocuments();
  return toPublished({ ...published, publishedAt: published.publishedAt });
}

/**
 * A soft delete; the published versions stay. Answers the discarded draft's id.
 *
 * @throws {Forbidden} the session is not a site keeper.
 * @throws {NotFound} no draft is open.
 * @throws {StaleWrite} the draft has moved on since the editor read it, carrying the revision it is at now.
 */
export async function discardDocumentDraft(
  session: Session,
  documentId: string,
  input: { expectedRevision: number },
): Promise<string> {
  const admin = assertSiteAdmin(session);
  const open = await findDocumentDraft(admin, documentId);
  if (!open) throw new NotFound(NO_DRAFT);
  const [discarded] = await withAudit(session, (write) =>
    write.discardDocumentDraft(admin, open.id, input.expectedRevision),
  );
  if (!discarded) throw new NotFound(NO_DRAFT);
  return discarded.id;
}

/**
 * Makes no new version, and empties the cached public reads.
 *
 * @throws {Forbidden} the session is not a site keeper.
 * @throws {ValidationError} the title or lede is blank.
 * @throws {NotFound} the document is missing or deleted.
 */
export async function updateDocument(
  session: Session,
  documentId: string,
  input: { title: string; lede: string },
): Promise<DocumentHeading> {
  const admin = assertSiteAdmin(session);
  const values = parseInput(DocumentInput, input);
  const [row] = await withAudit(session, (write) =>
    write.updateDocument(admin, documentId, values),
  );
  if (!row) throw new NotFound(NO_DOCUMENT);
  expireDocuments();
  return { id: row.id, title: row.title, lede: row.lede };
}
