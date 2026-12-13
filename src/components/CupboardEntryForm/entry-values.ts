import { FIELDS } from './changes';
import type { CompendiumValues, CupboardOverrides } from './types';
import type { EntrySide, CupboardSide } from './types';

export function cupboardFormValues(
  entry: EntrySide,
  cupboardEntry: CupboardSide | null | undefined,
): { compendium: CompendiumValues; overrides: CupboardOverrides; revision: number | null } {
  return {
    revision: cupboardEntry?.revision ?? null,
    compendium: {
      name: entry.name,
      description: entry.description,
      safetyNotes: entry.safetyNotes,
      elements: entry.elements ?? [],
      celestialBodies: entry.celestialBodies ?? [],
      zodiacSigns: entry.zodiacSigns ?? [],
      colors: entry.colors ?? [],
    },
    overrides: Object.fromEntries(
      FIELDS.map((field) => [field, cupboardEntry?.[field] ?? null]),
    ) as CupboardOverrides,
  };
}
