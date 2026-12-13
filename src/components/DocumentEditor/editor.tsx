'use client';

import { type ReactElement, useMemo, useRef, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { graphql } from '@/lib/graphql-document';
import { TEXT_MAX_LENGTH, TITLE_MAX_LENGTH } from '@/lib/text-limits';
import { DOCUMENT_BODY_MAX_LENGTH } from '@/modules/documents/validation/limits';
import { useAutosave, type SaveResult } from '../../lib/autosave';
import { UNVERSIONED_DOCUMENT_KEYS } from '../../lib/unversioned-documents';
import { graphqlRequest } from '../../lib/graphql-client';
import { failureMessage, notDone, placeServerIssues } from '../../lib/graphql-failure';
import { DiscardQuestion, useDiscardGuard } from '../Modal';
import BusyButton from '../BusyButton';
import { FormErrorSummary, TextField } from '../Field';
import Notice from '../Notice';
import ConfirmedAction from '../ConfirmedAction';
import RichTextEditor, { markdownOf, useRichTextEditor } from '../RichTextEditor';
import { editorValueToMarkdown, markdownToEditorValue } from '../RichTextEditor/markdown';
import type { DocumentEditorProps, HeadingValues } from './types';

export const DRAFT_NOT_SAVED = notDone('The draft', 'saved');
export const DRAFT_NOT_PUBLISHED = notDone('The draft', 'published');
export const PUBLISHED_NOT_RESTORED = notDone('The published version', 'restored');

// The keeper's editor for one site document: the title, the lede and the text as the public page will draw them, saved as
// a draft only its admin sees (by the shared autosave, or at once by Save Draft), then published as the next version. A save, a publish and a
// restore send the draft's revision, so a second keeper's save in between is refused rather than overwritten (claude-docs/components/document-editor.md).

const SaveDraftDocument = graphql(`
  mutation SaveDocumentDraft(
    $documentId: ID!
    $title: String!
    $lede: String!
    $body: String!
    $expectedRevision: Int
  ) {
    saveDocumentDraft(
      documentId: $documentId
      title: $title
      lede: $lede
      body: $body
      expectedRevision: $expectedRevision
    ) {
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
  publishedTitle,
  publishedLede,
  publishedBody,
  revision: openRevision,
  nextNumber,
}: DocumentEditorProps): ReactElement => {
  const editor = useRichTextEditor(body);
  const [revision, setRevision] = useState(openRevision);
  const [dirty, setDirty] = useState(false);
  // The title and lede the draft last saved or opened with, and the published ones a restore goes back to.
  const [savedHeading, setSavedHeading] = useState<HeadingValues>({ title, lede });
  const [publishedHeading, setPublishedHeading] = useState<HeadingValues>({
    title: publishedTitle,
    lede: publishedLede,
  });
  // No rule in the form: a blank title or lede is sent and the server refuses it on its field. Errors are listed by
  // FormErrorSummary, so react-hook-form's own focus is off.
  const methods = useForm<HeadingValues>({
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    shouldFocusError: false,
    defaultValues: { title, lede },
  });
  const typed = useWatch({ control: methods.control });
  const typedTitle = typed.title ?? '';
  const typedLede = typed.lede ?? '';
  // Read from the values, not the form's dirty flag, which stays on when a field is typed back to what it was.
  const headingDirty = typedTitle !== savedHeading.title || typedLede !== savedHeading.lede;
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

  async function writeDraft(text: string, heading: HeadingValues): Promise<SaveResult> {
    setFailure(undefined);
    methods.clearErrors();
    setPublished(undefined);
    sendingRef.current = text;
    try {
      const { saveDocumentDraft } = await graphqlRequest(SaveDraftDocument, {
        documentId,
        title: heading.title,
        lede: heading.lede,
        body: text,
        expectedRevision: revisionRef.current,
      });
      savedRef.current = text;
      setSavedHeading(heading);
      revisionRef.current = saveDocumentDraft.revision;
      setRevision(saveDocumentDraft.revision);
      setDirty(markdownOf(editor) !== text);
      return {
        revision: saveDocumentDraft.revision,
        savedAt: new Date(),
        id: saveDocumentDraft.id,
      };
    } catch (error) {
      const placed = placeServerIssues(
        error,
        methods.setError,
        ({ path: [field] }) => (field === 'title' || field === 'lede' ? field : false),
        DRAFT_NOT_SAVED,
      );
      if (!placed) setFailure(failureMessage(error, DRAFT_NOT_SAVED));
      throw error;
    } finally {
      sendingRef.current = null;
    }
  }

  // A publish writes its own save, so the autosave sees nothing to save while it runs, and leaving is not held for it.
  const changed = dirty || headingDirty;
  const autosave = useAutosave<{ markdown: string; title: string; lede: string; retry: number }>({
    value: useMemo(
      () => ({ markdown, title: typedTitle, lede: typedLede, retry }),
      [markdown, typedTitle, typedLede, retry],
    ),
    dirty: changed && !publishing,
    enabled: !publishing,
    save: ({ markdown: text, title: heading, lede: summary }) =>
      writeDraft(text, { title: heading, lede: summary }),
    revision: openRevision,
  });
  const saving = autosave.status === 'saving';
  const guard = useDiscardGuard(changed && !saving && !publishing);
  // A document with no public version pages names no version, as the number means nothing there.
  const versionShown = !(UNVERSIONED_DOCUMENT_KEYS as ReadonlySet<string>).has(documentKey);
  const status = changed
    ? 'Unsaved changes.'
    : revision !== null
      ? 'Draft saved.'
      : versionShown
        ? `Showing version ${nextNumber - 1}.`
        : null;

  async function publish(): Promise<void> {
    setPublishing(true);
    try {
      const heading = methods.getValues();
      if (changed) await writeDraft(markdownOf(editor), heading);
      const { publishDocumentDraft } = await graphqlRequest(PublishDraftDocument, {
        documentId,
        expectedRevision: revisionRef.current,
      });
      revisionRef.current = null;
      setRevision(null);
      setDirty(false);
      setPublishedHeading(heading);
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
    methods.reset(publishedHeading);
    setSavedHeading(publishedHeading);
    methods.clearErrors();
    setMarkdown(text);
    setRevision(null);
    setDirty(false);
    setFailure(undefined);
    setPublished(undefined);
  }

  // Through handleSubmit so the error summary lists what the server refuses, as for any form.
  const saveNow = methods.handleSubmit(() => autosave.flush().catch(() => {}));

  return (
    <div className="document-editor">
      <h2>{publishedHeading.title}</h2>
      <FormProvider {...methods}>
        <form
          className="form document-editor__heading"
          onSubmit={(event) => {
            event.preventDefault();
            void saveNow();
          }}
          noValidate
        >
          {methods.formState.errors.root?.message && (
            <Notice kind="error">{methods.formState.errors.root.message}</Notice>
          )}
          <FormErrorSummary />
          <TextField<HeadingValues>
            name="title"
            label="Title"
            required
            limit={TITLE_MAX_LENGTH}
            placeholder="Add Title"
          />
          <TextField<HeadingValues>
            name="lede"
            label="Lede"
            required
            multiline
            rows={2}
            limit={TEXT_MAX_LENGTH}
            placeholder="Add Lede"
            hint="The line under the title"
          />
        </form>
      </FormProvider>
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
          disabled={!changed || saving}
          onClick={() => void saveNow()}
        >
          Save Draft
        </BusyButton>
        <ConfirmedAction
          label="Publish"
          accessibleName="Publish"
          openClass="btn btn--caution"
          title={`Publish ${publishedHeading.title}`}
          question={<PublishQuestion documentKey={documentKey} title={publishedHeading.title} />}
          busy="Publishing"
          confirmClass="btn btn--caution"
          disabled={(revision === null && !changed) || saving}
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
          disabled={(revision === null && !changed) || saving || publishing}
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
