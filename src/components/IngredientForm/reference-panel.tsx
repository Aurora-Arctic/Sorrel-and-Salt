'use client';

import { TEXT_MAX_LENGTH, TITLE_MAX_LENGTH } from '@/lib/text-limits';
import { useMutation, useQuery } from '@tanstack/react-query';
import { type KeyboardEvent, type ReactElement, useEffect, useId, useMemo, useRef } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { graphqlQuery, graphqlRequest } from '../../lib/graphql-client';
import Notice from '../Notice';
import { FORMAT_OF } from '@/modules/ingredients/validation/reference-format';
import {
  FormActions,
  FormHistoryButtons,
  FormErrorSummary,
  FormHistoryContext,
  SelectField,
  TextField,
  useFormHistory,
} from '../Field';
import { HeaderSlotContext } from '../Modal';
import type {
  EditSourcePanelProps,
  PanelFormProps,
  ReferenceFieldName,
  ReferenceFormValues,
  ReferencePanelProps,
  ReferenceSendInput,
  SavedReference,
} from './types';
import { useReportPanelChanges } from './panel-changes';
import { notDone, placeServerIssues } from '../../lib/graphql-failure';
import { CreateReferenceDocument, UpdateReferenceDocument, ReferenceDocument } from './documents';
import {
  EMPTY_REFERENCE,
  KIND_OPTIONS,
  FIELDS_OF,
  FIELD_NAMES,
  shownFor,
  referenceValuesOf,
  referenceResolver,
} from './reference-fields';
import { PanelHead, HowToCite, ReferenceDayField, ScholarlyField } from './reference-panel-parts';

const EDIT_SOURCE_TITLE = 'Edit Source';
export const REFERENCE_NOT_SAVED = notDone('The reference', 'saved');

// The citation sub-form: a new source written to this coven without leaving the ingredient form.
// A fieldset running its own react-hook-form, as a <form> cannot nest in the ingredient's; opened
// on a recorded source it edits that one (claude-docs/components/ingredient-form.md, "The new reference panel").

/**
 * The panel: a new source, or with `editing`, that source, read whole by id
 * before its fields are shown, since a row carries only its short form's.
 */
export default function ReferencePanel(props: ReferencePanelProps): ReactElement {
  return props.editing ? (
    <EditSourcePanel {...props} editing={props.editing} />
  ) : (
    <PanelForm {...props} defaults={EMPTY_REFERENCE} />
  );
}

function EditSourcePanel({ editing, ...props }: EditSourcePanelProps): ReactElement {
  const legendId = useId();
  const { data, isError } = useQuery({
    ...graphqlQuery(ReferenceDocument, {
      workspaceId: editing.isGlobal ? null : props.workspaceId,
      id: editing.id,
    }),
    gcTime: 0,
    throwOnError: false,
  });
  // Values made once per read, so the form is not handed new defaults each render.
  const defaults = useMemo(() => data && referenceValuesOf(data.reference), [data]);

  if (defaults) return <PanelForm {...props} editing={editing} defaults={defaults} />;
  return (
    <fieldset className="fieldset ingredient-form__panel" aria-label={EDIT_SOURCE_TITLE}>
      <legend className="fieldset__legend" id={legendId}>
        {EDIT_SOURCE_TITLE}
      </legend>
      <PanelHead legend={EDIT_SOURCE_TITLE} onClose={props.onCancel}>
        {!isError && <output className="ingredient-form__panel-note">Loading the source…</output>}
      </PanelHead>
      {isError && (
        <Notice kind="error">This source could not be loaded. Cancel, and try again.</Notice>
      )}
      <div className="form__actions">
        <button type="button" className="btn btn--quiet" onClick={props.onCancel}>
          Cancel
        </button>
      </div>
    </fieldset>
  );
}

function PanelForm({
  workspaceId,
  editing,
  defaults,
  summons,
  onSaved,
  onCancel,
}: PanelFormProps): ReactElement {
  const methods = useForm<ReferenceFormValues, unknown, ReferenceSendInput>({
    defaultValues: defaults,
    resolver: referenceResolver,
    shouldFocusError: false,
  });
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = methods;
  useReportPanelChanges(isDirty);
  const panel = useRef<HTMLFieldSetElement>(null);
  // The panel saves itself, so it keeps a history of its own; the ingredient
  // form's ignores keys pressed in here.
  const history = useFormHistory(methods, { root: panel });
  const legendId = useId();
  const noteId = useId();
  const citeId = useId();
  const kind = useWatch({ control, name: 'kind' });
  const shown = kind === '' ? [] : FIELDS_OF[kind];

  // Opened to be filled in, so the kind, which decides the rest, takes the focus; `setFocus` waits
  // a tick, and asked for again while open it does the same, with the panel's top in view.
  useEffect(() => {
    panel.current?.scrollIntoView?.({ block: 'start' });
    panel.current?.querySelector<HTMLElement>('[role="combobox"]')?.focus({ preventScroll: true });
  }, [summons]);

  // A new source is written to this coven, or the compendium; an edited one
  // in its own tier, which in a coven's form is the coven's, since only its
  // own sources offer the edit.
  const mutation = useMutation({
    mutationFn: async (input: ReferenceSendInput): Promise<SavedReference> =>
      editing
        ? (
            await graphqlRequest(UpdateReferenceDocument, {
              workspaceId: editing.isGlobal ? null : workspaceId,
              id: editing.id,
              input,
            })
          ).updateReference
        : (await graphqlRequest(CreateReferenceDocument, { workspaceId, input })).createReference,
  });

  const save = async (input: ReferenceSendInput): Promise<void> => {
    try {
      onSaved(await mutation.mutateAsync(input));
    } catch (error) {
      const visible = shownFor(kind);
      placeServerIssues(
        error,
        setError,
        ({ path: [field, ...rest] }) => {
          if (rest.length > 0) return undefined;
          if (field === 'kind') return 'kind';
          return visible.has(field as ReferenceFieldName)
            ? (field as ReferenceFieldName)
            : undefined;
        },
        REFERENCE_NOT_SAVED,
      );
    }
  };
  const submit = () => void handleSubmit(save)();

  // Enter in a field would submit the ingredient form around the panel; here
  // it saves the source, as Enter in a form of its own would.
  const onKeyDown = (event: KeyboardEvent<HTMLFieldSetElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    if (!(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    submit();
  };

  const noun = editing ? 'Source' : 'Reference';
  const legend = editing ? 'Edit Source' : 'New Reference';
  return (
    <FormProvider {...methods}>
      <FormHistoryContext.Provider value={history}>
        {/* A group, named by its legend, holding its own save: a save with
          nothing chosen asks for the kind first. Its keydown is the fields'
          Enter, heard as it bubbles, not a control of its own. An edit is
          described by what it will reach. */}
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
        <fieldset
          ref={panel}
          className="fieldset ingredient-form__panel"
          aria-label={legend}
          aria-describedby={editing ? `${noteId} ${citeId}` : citeId}
          onKeyDown={onKeyDown}
        >
          <legend className="fieldset__legend" id={legendId}>
            {legend}
          </legend>
          <PanelHead
            legend={legend}
            held={isSubmitting}
            onClose={onCancel}
            tip={<HowToCite id={citeId} />}
            history={
              // Never the modal's header: that is the ingredient form's history.
              <HeaderSlotContext.Provider value={null}>
                <FormHistoryButtons />
              </HeaderSlotContext.Provider>
            }
          >
            {editing && (
              <p className="ingredient-form__panel-note" id={noteId}>
                A change here reaches every entry citing this source.
              </p>
            )}
          </PanelHead>
          {errors.root && <Notice kind="error">{errors.root.message}</Notice>}
          <FormErrorSummary within={panel} />
          <SelectField<ReferenceFormValues>
            name="kind"
            label="Kind"
            placeholder="Choose a Kind"
            options={KIND_OPTIONS}
            required
            // A kind decides which fields are refused, so a change revalidates them.
            deps={FIELD_NAMES}
          />
          {shown.map((spec) =>
            spec.type === 'date' ? (
              <ReferenceDayField key={spec.name} spec={spec} />
            ) : (
              <TextField<ReferenceFormValues>
                key={spec.name}
                {...spec}
                format={FORMAT_OF[spec.name]}
                limit={spec.name === 'title' ? TITLE_MAX_LENGTH : TEXT_MAX_LENGTH}
              />
            ),
          )}
          {/* A compendium source's alone: absent from a coven's, not hidden. */}
          {(editing ? editing.isGlobal : workspaceId === null) && <ScholarlyField />}
          {/* Held down from the press to the answer, as the ingredient's saves are, so a source
            being written is never left half-added; Save is off until something is entered or
            changed, and Cancel is quiet. */}
          <FormActions
            noun={noun}
            dirty={isDirty}
            submitting={isSubmitting}
            onSave={submit}
            onCancel={onCancel}
            holdCancel
          />
        </fieldset>
      </FormHistoryContext.Provider>
    </FormProvider>
  );
}
