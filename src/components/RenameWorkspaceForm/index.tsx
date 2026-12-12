'use client';

import { useMutation } from '@tanstack/react-query';
import { type FormEvent, type ReactElement, useState } from 'react';
import { graphql } from '@/lib/graphql-document';
import { graphqlRequest } from '../../lib/graphql-client';
import { usePendingNavigation } from '../../lib/navigation';
import { COVEN_NAME_LIMIT, CovenName } from '@/modules/coven/validation/workspace-name';
import { FormActions } from '../Field';
import { PlainTextField } from '../Field/plain-text-field';
import { notDone } from '../../lib/graphql-failure';
import { useNameField } from '../Field/use-name-field';
import { DiscardQuestion, useDiscardGuard } from '../Modal';
import Notice from '../Notice';
import { covenPath } from '@/lib/coven-path';
import type { RenameWorkspaceFormProps } from './types';

export const COVEN_NOT_RENAMED = notDone('The coven', 'renamed');

// A plain controlled input, as CreateWorkspaceForm is: every refusal is the server's (claude-docs/components/rename-workspace-form.md).

const RenameWorkspaceDocument = graphql(`
  mutation RenameWorkspace($workspaceId: ID!, $name: String!) {
    renameWorkspace(workspaceId: $workspaceId, name: $name) {
      id
      name
      slug
    }
  }
`);

const RenameWorkspaceForm = ({ workspaceId, name }: RenameWorkspaceFormProps): ReactElement => {
  const { navigate, refresh } = usePendingNavigation();
  const field = useNameField(name, CovenName, COVEN_NOT_RENAMED);
  const { value, setValue, typed, alert, setAlert, fieldError } = field;
  // Stays busy until the coven's new address has loaded, so a second press cannot rename twice.
  const [leaving, setLeaving] = useState(false);

  const mutation = useMutation({
    mutationFn: (typed: string) =>
      graphqlRequest(RenameWorkspaceDocument, { workspaceId, name: typed }),
    onSuccess: ({ renameWorkspace: { slug } }) => {
      setLeaving(true);
      navigate(covenPath(slug));
      // The shell's switcher lists the viewer's covens from the layout, which a client-side push does not re-run.
      refresh();
    },
    onError: field.fail,
  });

  const busy = mutation.isPending || leaving;
  // Outer whitespace is no change, and a blank name is none: the service refuses it.
  const dirty = typed !== '' && typed !== name;
  const discard = useDiscardGuard(value !== name && !busy);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    // A disabled submit stops a click, not a form submitted by other means.
    if (!dirty || busy) return;
    setAlert(undefined);
    if (field.check()) mutation.mutate(value);
  };

  const cancel = (): void => field.reset();

  return (
    <>
      {alert && <Notice kind="error">{alert}</Notice>}
      <form className="form form--inline-actions" onSubmit={handleSubmit} noValidate>
        <PlainTextField
          label="Name"
          required
          autoComplete="off"
          limit={COVEN_NAME_LIMIT}
          value={value}
          onChange={setValue}
          error={fieldError}
        />
        <FormActions noun="Coven" dirty={dirty} submitting={busy} holdCancel onCancel={cancel} />
        {discard.asking && <DiscardQuestion guard={discard} />}
      </form>
    </>
  );
};

export default RenameWorkspaceForm;
