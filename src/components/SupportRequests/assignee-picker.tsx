'use client';

import { type ReactElement, useId, useMemo, useState } from 'react';
import { graphql } from '@/lib/graphql-document';
import type { SupportAssigneesQuery } from '@/gql/graphql';
import { ComboboxTypeahead } from '../Combobox/typeahead';
import type { ComboboxChoice } from '../Combobox/types';
import { FieldShell, fieldDescription } from '../Field';
import { useLookup } from '../IngredientForm/suggestions';
import type { AssigneePickerProps } from './types';

const SupportAssigneesDocument = graphql(`
  query SupportAssignees($query: String, $first: Int) {
    supportAssignees(query: $query, first: $first) {
      edges {
        node {
          id
          name
        }
      }
    }
  }
`);

const choicesOf = (data: SupportAssigneesQuery): ComboboxChoice[] =>
  data.supportAssignees.edges.map(({ node }) => ({ value: node.id, label: node.name }));

/** A search box over the Keepers and Curators the server offers for the typed name; it asks nothing until focused. */
export default function AssigneePicker({
  current,
  busy,
  onPick,
}: AssigneePickerProps): ReactElement {
  const id = useId();
  const field = fieldDescription({ id });
  const [focused, setFocused] = useState(false);
  const [typed, setTyped] = useState('');
  const { options, pending } = useLookup(SupportAssigneesDocument, {}, typed, focused, choicesOf);
  // The current assignee stays chosen whether or not the search offers them: a paused one is not offered.
  const choices = useMemo(
    () =>
      current && !options.some((choice) => choice.value === current.id)
        ? [
            ...options,
            {
              value: current.id,
              label: current.name,
              ...(current.paused ? { qualifier: { text: 'Paused' } } : {}),
            },
          ]
        : options,
    [options, current],
  );

  return (
    <FieldShell label="Assignee" {...field}>
      <ComboboxTypeahead
        id={field.controlId}
        label="Assignee"
        labelId={field.labelId}
        value={current?.id ?? ''}
        choices={choices}
        clearable
        placeholder="Search Staff"
        onFocus={() => setFocused(true)}
        pending={pending}
        onSearch={(text) => {
          setTyped(text);
          if (text) setFocused(true);
        }}
        onChange={() => undefined}
        onSettle={(picked) => {
          if (busy || picked === (current?.id ?? '')) return;
          onPick(picked || null);
        }}
        aria-describedby={field.aria['aria-describedby']}
      />
    </FieldShell>
  );
}
