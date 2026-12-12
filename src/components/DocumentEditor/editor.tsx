'use client';

import { type ReactElement, useMemo, useRef, useState } from 'react';
import { graphql } from '@/lib/graphql-document';
import { DOCUMENT_BODY_MAX_LENGTH } from '@/modules/documents/validation/limits';
import { useAutosave, type SaveResult } from '../../lib/autosave';
import { UNVERSIONED_DOCUMENT_KEYS } from '../../lib/unversioned-documents';
import { graphqlRequest } from '../../lib/graphql-client';
import { failureMessage, notDone } from '../../lib/graphql-failure';
import { DiscardQuestion, useDiscardGuard } from '../Modal';
import BusyButton from '../BusyButton';
import Notice from '../Notice';
import ConfirmedAction from '../ConfirmedAction';
import RichTextEditor, { markdownOf, useRichTextEditor } from '../RichTextEditor';
import { editorValueToMarkdown, markdownToEditorValue } from '../RichTextEditor/markdown';
import DocumentTitleForm from './title-form';
import type { DocumentEditorProps } from './types';

export const DRAFT_NOT_SAVED = notDone('The draft', 'saved');
export const DRAFT_NOT_PUBLISHED = notDone('The draft', 'published');
export const PUBLISHED_NOT_RESTORED = notDone('The published version', 'restored');

// The keeper's editor for one site document: the text as the public page will draw it, saved as a draft only its admin
// sees (by the shared autosave, or at once by Save Draft), then published as the next version. A save, a publish and a
// restore send the draft's revision, so a second keeper's save in between is refused rather than overwritten (claude-docs/components/document-editor.md).

const SaveDraftDocument = graphql(`
  mutation SaveDocumentDraft($documentId: ID!, $body: String!, $expectedRevision: Int) {
    saveDocumentDraft(documentId: $documentId, body: $body, expectedRevision: $expectedRevision) {
      id
      revision
    }
  }
`);

const DiscardDraftDocument = graphql(`
  mutation DiscardDocumentDraft($documentId: ID!, $expectedRevision: Int!) {
    discardDocumentDraft(documentId: $documentId, expectedRevision: $expectedRevision)
  }
`);

const PublishDraftDocument = graphql(`
  mutation PublishDocumentDraft($documentId: ID!, $expectedRevision: Int) {
    publishDocumentDraft(documentId: $documentId, expectedRevision: $expectedRevision) {
      number
    }
  }
`);

function PublishQuestion({
  documentKey,
  title,
}: {
  documentKey: string;
  title: string;
}): ReactElement {
  return documentKey === 'terms' ? (
    <>
      Publish this as the new terms of use? Every account will be asked to agree to them again
      before it can use the site.
    </>
  ) : documentKey === 'disclaimer' || documentKey === 'code-of-ethics' ? (
    <>
      Publish this as the new {title}? The terms of use include it, so every account will be asked
      to agree to them again before it can use the site.
    </>
  ) : (
    <>
      Publish this as the new {title}? Readers see it at once, and the version it replaces stays
      listed on the page.
    </>
  );
}

const DocumentEditor = ({
  documentId,
  documentKey,
  title,
  lede,
  body,
  publishedBody,
  revision: openRevision,
  nextNumber,
}: DocumentEditorProps): ReactElement => {
  const editor = useRichTextEditor(body);
  const [revision, setRevision] = useState(openRevision);
  const [dirty, setDirty] = useState(false);
  const [headingDirty, setHeadingDirty] = useState(false);
  const [markdown, setMarkdown] = useState(() => markdownOf(editor));
  const [publishing, setPublishing] = useState(false);
  // Bumped when a publish fails with text still unsaved, so the autosave sees that text as a fresh change.
  const [retry, setRetry] = useState(0);
  const [failure, setFailure] = useState<string>();
  const [published, setPublished] = useState<number>();
  // The revision a write must send, kept in a ref too: a publish that saves first reads the revision that save returned.
  const revisionRef = useRef(openRevision);
  // The markdown last opened or saved, so undoing back to it leaves nothing to save; read from
  // the editor, not `body`, as the editor writes markdown a little differently from how it was
  // read.
  const savedRef = useRef<string | null>(null);
  savedRef.current ??= markdownOf(editor);
  // The markdown a save in flight is writing: a change is measured against it, so one that puts back the text saved before it
  // still counts, and the autosave sends it once that save lands.
  const sendingRef = useRef<string | null>(null);

  async function writeDraft(text: string): Promise<SaveResult> {
    setFailure(undefined);
    setPublished(undefined);
    sendingRef.current = text;
    try {
      const { saveDocumentDraft } = await graphqlRequest(SaveDraftDocument, {
        documentId,
        body: text,
        expectedRevision: revisionRef.current,
      });
      savedRef.current = text;
      revisionRef.current = saveDocumentDraft.revision;
      setRevision(saveDocumentDraft.revision);
      setDirty(markdownOf(editor) !== text);
      return {
        revision: saveDocumentDraft.revision,
        savedAt: new Date(),
        id: saveDocumentDraft.id,
      };
    } catch (error) {
      setFailure(failureMessage(error, DRAFT_NOT_SAVED));
      throw error;
    } finally {
      sendingRef.current = null;
    }
  }

  // A publish writes its own save, so the autosave sees nothing to save while it runs, and leaving is not held for it.
  const autosave = useAutosave<{ markdown: string; retry: number }>({
    value: useMemo(() => ({ markdown, retry }), [markdown, retry]),
    dirty: dirty && !publishing,
    enabled: !publishing,
    save: ({ markdown: text }) => writeDraft(text),
    revision: openRevision,
  });
  const saving = autosave.status === 'saving';
  const guard = useDiscardGuard((dirty && !saving && !publishing) || headingDirty);
  // A document with no public version pages names no version, as the number means nothing there.
  const versionShown = !(UNVERSIONED_DOCUMENT_KEYS as ReadonlySet<string>).has(documentKey);
  const status = dirty
    ? 'Unsaved changes.'
    : revision !== null
      ? 'Draft saved.'
      : versionShown
        ? `Showing version ${nextNumber - 1}.`
        : null;

  async function publish(): Promise<void> {
    setPublishing(true);
    try {
      if (dirty) await writeDraft(markdownOf(editor));
      const { publishDocumentDraft } = await graphqlRequest(PublishDraftDocument, {
        documentId,
        expectedRevision: revisionRef.current,
      });
      revisionRef.current = null;
      setRevision(null);
      setDirty(false);
      setFailure(undefined);
      setPublished(publishDocumentDraft.number);
    } catch (error) {
      setRetry((count) => count + 1);
      throw error;
    } finally {
      setPublishing(false);
    }
  }

  async function restore(): Promise<void> {
    if (revisionRef.current !== null) {
      await graphqlRequest(DiscardDraftDocument, {
        documentId,
        expectedRevision: revisionRef.current,
      });
    }
    const restored = markdownToEditorValue(publishedBody);
    const text = editorValueToMarkdown(restored as never);
    savedRef.current = text;
    revisionRef.current = null;
    editor.tf.setValue(restored);
    setMarkdown(text);
    setRevision(null);
    setDirty(false);
    setFailure(undefined);
    setPublished(undefined);
  }

  return (
    <div className="document-editor">
      <h2>{title}</h2>
      <DocumentTitleForm
        documentId={documentId}
        title={title}
        lede={lede}
        onDirtyChange={setHeadingDirty}
      />
      <RichTextEditor
        editor={editor}
        label="Document Text"
        limit={DOCUMENT_BODY_MAX_LENGTH}
        onMarkdownChange={(text) => {
          setMarkdown(text);
          setDirty(text !== (sendingRef.current ?? savedRef.current));
        }}
      />
      <div className="document-editor__bar">
        <BusyButton
          className="btn"
          type="button"
          busy={saving}
          busyLabel="Saving Draft"
          disabled={!dirty || saving}
          onClick={() => autosave.flush().catch(() => {})}
        >
          Save Draft
        </BusyButton>
        <ConfirmedAction
          label="Publish"
          accessibleName="Publish"
          openClass="btn btn--caution"
          title={`Publish ${title}`}
          question={<PublishQuestion documentKey={documentKey} title={title} />}
          busy="Publishing"
          confirmClass="btn btn--caution"
          disabled={(revision === null && !dirty) || saving}
          send={publish}
          fallback={DRAFT_NOT_PUBLISHED}
          closeOnSent
        />
        <ConfirmedAction
          label="Restore"
          accessibleName="Restore Published Version"
          confirmLabel="Restore Published Version"
          openClass="btn btn--quiet"
          title="Restore Published Version"
          question={
            <>
              Throw away every change since the last publish and show the published text again?
              Readers see no change, and the changes cannot be brought back.
            </>
          }
          busy="Restoring"
          confirmClass="btn btn--destructive"
          disabled={(revision === null && !dirty) || saving || publishing}
          send={restore}
          fallback={PUBLISHED_NOT_RESTORED}
          closeOnSent
        />
        {status && <p className="document-editor__status">{status}</p>}
      </div>
      {guard.asking && <DiscardQuestion guard={guard} />}
      {failure && <Notice kind="error">{failure}</Notice>}
      {published !== undefined && <Notice kind="success">Published as version {published}.</Notice>}
    </div>
  );
};

export default DocumentEditor;
