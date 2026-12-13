'use client';

import { type ReactElement, type ReactNode, useState } from 'react';
import { type FieldPath, useController, useFormContext } from 'react-hook-form';
import IconTip from '../IconTip';
import InfoTip from '../InfoTip';
import { RemoveIcon } from './icons';
import { latestDay } from '@/modules/ingredients/validation/reference-format';
import { DateFieldShell, SwitchField, useField } from '../Field';
import type { ReferenceFieldSpec, ReferenceFormValues } from './types';

/**
 * The panel's head, one line: its title, then at the end edge its Undo and Redo, any tip, and a ×
 * that closes it as Cancel does (claude-docs/components/ingredient-form.md, "The new reference panel").
 */
export function PanelHead({
  legend,
  held = false,
  onClose,
  tip,
  history,
  children,
}: {
  legend: string;
  held?: boolean;
  onClose: () => void;
  tip?: ReactNode;
  history?: ReactNode;
  children?: ReactNode;
}): ReactElement {
  return (
    <div className="ingredient-form__panel-head">
      {children}
      <div className="ingredient-form__panel-end">
        {history}
        {tip}
        <IconTip tip="Close">
          <button
            type="button"
            className="ingredient-form__icon-button"
            aria-label={`Close ${legend}`}
            disabled={held}
            onClick={onClose}
          >
            <RemoveIcon />
          </button>
        </IconTip>
      </div>
    </div>
  );
}

/**
 * How to cite, said once for the whole panel and named by its `aria-describedby`, one rule to a
 * line (claude-docs/components/ingredient-form.md, "The new reference panel").
 */
const CITE_RULES = [
  'Names as printed, the first author inverted (Shelley, Mary).',
  'Edition and volume as printed (2nd ed., Vol. 2).',
  'Contributors as a sentence (Translated by Angela Hall).',
  'A date as precise as the source gives it.',
  'Underscores round a title inside a title italicise it (_Hamlet_).',
  'A note prints after the citation, in brackets.',
];

export function HowToCite({ id }: { id: string }): ReactElement {
  return (
    <InfoTip id={id} label="How to Cite">
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- these sit in a tooltip bubble as phrasing content; a ul would break the paragraph around it */}
      <span role="list" className="ingredient-form__cite-rules">
        {CITE_RULES.map((rule) => (
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- these sit in a tooltip bubble as phrasing content; an li would break the paragraph around it
          <span key={rule} role="listitem" className="ingredient-form__cite-rule">
            {rule}
          </span>
        ))}
      </span>
    </InfoTip>
  );
}

/**
 * A day, picked from a calendar that offers none past tomorrow, the latest the server accepts. An optional
 * day can be cleared again, as the calendar has no way to unpick one.
 */
export function ReferenceDayField({ spec }: { spec: ReferenceFieldSpec }): ReactElement {
  const name = spec.name as FieldPath<ReferenceFormValues>;
  const { control } = useFormContext<ReferenceFormValues>();
  const { field } = useController({ control, name });
  const description = useField<ReferenceFormValues>(name);
  const [latest] = useState(() => latestDay());
  const value = typeof field.value === 'string' ? field.value : '';
  return (
    <DateFieldShell
      description={description}
      label={spec.label}
      required={spec.required}
      value={value}
      max={latest}
      onChange={field.onChange}
      action={
        value !== '' && !spec.required ? (
          <button
            type="button"
            className="field__label-action"
            aria-label={`Clear ${spec.label}`}
            onClick={() => field.onChange('')}
          >
            Clear
          </button>
        ) : undefined
      }
    />
  );
}

export function ScholarlyField(): ReactElement {
  const { control } = useFormContext<ReferenceFormValues>();
  const { field } = useController({ control, name: 'scholarly' });
  return (
    <SwitchField
      label="Scholarly"
      name={field.name}
      value="1"
      checked={field.value}
      onChange={field.onChange}
      hint="Edited or reviewed by scholars: a peer-reviewed journal, a university, its press or museum, an academic press, a learned society's series, or a reference work with signed articles. Not a trade press, a wiki, a site that republishes others' works, or an unsigned site."
    />
  );
}
