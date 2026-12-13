import { useMutation } from '@tanstack/react-query';
import { type RefObject, useState } from 'react';
import type { FieldValues } from 'react-hook-form';
import { placeServerIssues } from '../../lib/graphql-failure';

import { useResultFocus } from '../../lib/use-result-focus';

import type { FormHistory } from './types';
import { useFormHistory } from './use-form-history';
import type { EntityFormOptions } from './types';

/**
 * The wiring a curated record's save form repeats: the guard over unsaved changes, the undo
 * history, the save mutation and where a refused save is said. Each form keeps its fields and
 * its delete, whose refusal it places (claude-docs/components/group-form.md).
 */
export function useEntityForm<Values extends FieldValues>({
  methods,
  discard,
  save,
  onDone,
  toField,
  asking = false,
  fallback,
}: EntityFormOptions<Values>): {
  root: RefObject<HTMLFormElement | null>;
  history: FormHistory;
  alert: string | undefined;
  setAlert: (alert: string | undefined) => void;
  rootError: string | undefined;
  /** Moves the focus to the alert marked `result` once it is drawn; a refused delete calls `settle('result')`. */
  settle: (prefer?: 'result') => void;
  send: (values: Values) => Promise<void>;
} {
  const {
    setError,
    formState: { errors },
  } = methods;
  const { ref: root, settle } = useResultFocus<HTMLFormElement>();
  const history = useFormHistory(methods, { root, enabled: !discard.asking && !asking });
  const [alert, setAlert] = useState<string>();
  const saving = useMutation({ mutationFn: save });

  const send = async (values: Values): Promise<void> => {
    setAlert(undefined);
    try {
      await saving.mutateAsync(values);
      onDone();
    } catch (error) {
      let fielded = false;
      placeServerIssues(
        error,
        setError,
        (issue) => {
          const field = toField(issue);
          fielded ||= field !== undefined;
          return field;
        },
        fallback,
      );
      // A field marked takes the error summary, which holds the focus itself.
      if (!fielded) settle();
    }
  };

  return {
    root,
    history,
    alert,
    setAlert,
    rootError: errors.root?.message ?? alert,
    settle,
    send,
  };
}
