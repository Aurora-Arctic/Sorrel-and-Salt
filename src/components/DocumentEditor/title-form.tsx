'use client';

import { type ReactElement, useEffect, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { graphql } from '@/lib/graphql-document';
import { TEXT_MAX_LENGTH, TITLE_MAX_LENGTH } from '@/lib/text-limits';
import { DocumentInput } from '@/modules/documents/validation/documents';
import { graphqlRequest } from '../../lib/graphql-client';
import { notDone, placeServerIssues } from '../../lib/graphql-failure';
import { usePendingNavigation } from '../../lib/navigation';
import { typedResolver } from '../../lib/typed-resolver';
import { FormActions, FormErrorSummary, TextField } from '../Field';
import Notice from '../Notice';
import type { DocumentTitleFormProps, HeadingValues } from './types';

export const HEADING_NOT_SAVED = notDone('The title and lede', 'saved');

// The title and lede sit on the document's row, not in a version: a save changes the public page at once and makes no
// version, so it never asks an account to agree again.

const UpdateDocumentDocument = graphql(`
  mutation UpdateDocument($id: ID!, $input: DocumentInput!) {
    updateDocument(id: $id, input: $input) {
      id
      title
      lede
    }
  }
`);

const DocumentTitleForm = ({
  documentId,
  title,
  lede,
  onDirtyChange,
}: DocumentTitleFormProps): ReactElement => {
  const { refresh } = usePendingNavigation();
  const [saved, setSaved] = useState<HeadingValues>({ title, lede });
  const methods = useForm<HeadingValues>({
    // Checked on Save, then as typed: both fields are required, and an emptied required field is flagged only on Save, so a check on leaving would say nothing a save does not.
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    shouldFocusError: false,
    defaultValues: saved,
    resolver: typedResolver<HeadingValues>(DocumentInput),
  });
  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = methods;
  const typed = useWatch({ control });
  // Read from the values, not the form's dirty flag, which stays on when a field is typed back to what it was.
  const isDirty = typed.title !== saved.title || typed.lede !== saved.lede;

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  const [saving, setSaving] = useState(false);

  const send = async (values: HeadingValues): Promise<void> => {
    setSaving(true);
    try {
      const { updateDocument } = await graphqlRequest(UpdateDocumentDocument, {
        id: documentId,
        input: values,
      });
      const now = { title: updateDocument.title, lede: updateDocument.lede };
      setSaved(now);
      reset(now);
      refresh();
    } catch (error) {
      placeServerIssues(
        error,
        setError,
        ({ path: [field] }) => (field === 'title' || field === 'lede' ? field : undefined),
        HEADING_NOT_SAVED,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormProvider {...methods}>
      <form className="form document-editor__heading" onSubmit={handleSubmit(send)} noValidate>
        {errors.root?.message && <Notice kind="error">{errors.root.message}</Notice>}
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
        <FormActions
          noun="Title and Lede"
          label="Save Title and Lede"
          dirty={isDirty}
          submitting={saving}
        />
      </form>
    </FormProvider>
  );
};

export default DocumentTitleForm;
