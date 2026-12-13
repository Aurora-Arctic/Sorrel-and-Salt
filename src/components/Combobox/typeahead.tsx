'use client';

import { type ReactElement, useMemo, useRef, useState } from 'react';
import { fold } from '@/lib/text';
import Combobox from '.';
import type { ComboboxChoice, ComboboxOption, ComboboxTypeaheadProps } from './types';

// A closed set chosen by typing, react-select's single select: only a choice is ever the value. Not re-exported from the folder's index, as the lint refuses an import cycle
// (claude-docs/components/combobox.md, "The type-ahead box").

const choiceNamed = (choices: readonly ComboboxChoice[], text: string) =>
  choices.find((choice) => fold(choice.label) === fold(text));

export function ComboboxTypeahead({
  id,
  label,
  labelId,
  value,
  onChange,
  onSettle,
  onBlur,
  onFocus,
  onSearch,
  pending = false,
  choices,
  placeholder,
  required,
  clearable,
  match,
  inputRef,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
}: ComboboxTypeaheadProps): ReactElement {
  // The clear returns the focus to the box; that is not the person coming to it, so `onFocus` is not told.
  const returning = useRef(false);
  const selected = choices.find((choice) => choice.value === value);
  const [text, setText] = useState(selected?.label ?? '');
  // A value set from outside writes its label into the box, unless the text already names it.
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    if (selected && choiceNamed(choices, text) !== selected) setText(selected.label);
  }

  const query = selected && text === selected.label ? '' : fold(text);
  // A qualified row shows its qualifier in brackets; the pick's text and query match the label.
  const suggestions = useMemo(
    () => ({
      options: (query === ''
        ? choices
        : match
          ? match(query)
          : choices.filter((choice) => fold(choice.label).includes(query))
      ).map((choice): ComboboxOption => ({
        value: choice.label,
        label: choice.qualifier ? `${choice.label} (${choice.qualifier.text})` : undefined,
        key: choice.value,
        icon: choice.icon,
      })),
      pending,
    }),
    [choices, query, match, pending],
  );

  const type = (next: string) => {
    setText(next);
    onSearch?.(next);
    const named = choiceNamed(choices, next)?.value ?? '';
    if (named !== value) onChange(named);
  };

  return (
    <Combobox
      id={id}
      label={label}
      labelId={labelId}
      value={text}
      onChange={type}
      onPick={(picked, option) => {
        if (!option?.key) return;
        setText(picked);
        onSearch?.('');
        if (option.key !== value) onChange(option.key);
        onSettle?.(option.key);
      }}
      onFocus={() => {
        if (returning.current) returning.current = false;
        else onFocus?.();
      }}
      onBlur={() => {
        const named = choiceNamed(choices, text);
        if (named && named.label !== text) setText(named.label);
        onSettle?.(named?.value ?? '');
        onBlur?.();
      }}
      // From the first render, so its room is kept while hidden and the box never changes width.
      clear={
        clearable
          ? {
              label: `Clear ${label}`,
              empty: text === '' && value === '',
              onClear: () => {
                setText('');
                onSearch?.('');
                if (value !== '') onChange('');
                onSettle?.('');
                // The pressed clear hides; the box keeps the focus.
                returning.current = true;
                document.getElementById(id)?.focus();
                returning.current = false;
              },
            }
          : undefined
      }
      suggestions={suggestions}
      qualifier={selected && text === selected.label ? selected.qualifier : undefined}
      icon={selected && text === selected.label ? selected.icon : undefined}
      offerTyped={false}
      highlightFirst
      noun="choice"
      placeholder={placeholder}
      required={required}
      inputRef={inputRef}
      aria-describedby={describedBy}
      aria-invalid={invalid}
    />
  );
}
