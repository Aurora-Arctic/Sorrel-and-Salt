import type { CupboardValues } from './types';
import type { CupboardFormValues } from './types';

const entries = (values: readonly string[]): { value: string }[] =>
  values.map((value) => ({ value }));

export function toForm(values: CupboardValues): CupboardFormValues {
  return {
    ...values,
    celestialBodies: entries(values.celestialBodies),
    zodiacSigns: entries(values.zodiacSigns),
    colors: entries(values.colors),
    drafts: { celestialBodies: '', zodiacSigns: '', colors: '' },
  };
}

export function fromForm(values: CupboardFormValues): CupboardValues {
  return {
    label: values.label,
    description: values.description,
    safetyNotes: values.safetyNotes,
    elements: values.elements,
    celestialBodies: values.celestialBodies.map(({ value }) => value),
    zodiacSigns: values.zodiacSigns.map(({ value }) => value),
    colors: values.colors.map(({ value }) => value),
  };
}
