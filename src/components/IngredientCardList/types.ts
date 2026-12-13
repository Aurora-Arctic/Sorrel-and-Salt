import type { NomenclatureKind } from '@/modules/ingredients/schema/ingredient-enums';
import type { CardCategory } from '../IngredientCard/types';
import type { SafetyVariant } from '../SafetyNote/types';
import type { EntryKind } from '../EntryMarks/types';

import type { ReactNode } from 'react';

export interface IngredientCardListProps {
  /** The list's accessible name, since the list has no visible heading of its own: "Ingredients". */
  label: string;
  density?: 'regular' | 'compact';
  children: ReactNode;
}

export interface Jar {
  form: string;
  quantity: number;
  threshold: number;
  unit: string;
}

export interface FixtureEntry {
  slug: string;
  label: string;
  formalName?: string;
  nomenclature?: NomenclatureKind;
  categories: CardCategory[];
  variants: SafetyVariant[];
  toxic?: boolean;
  safetyNotes?: string;
  kind: EntryKind;
  retired?: boolean;
  jars: Jar[];
}
