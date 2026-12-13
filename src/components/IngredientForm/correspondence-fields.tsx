import { LIST_ITEM_MAX_LENGTH } from '@/lib/text-limits';
import type { ReactElement } from 'react';
import { ListField, MultiSelectField } from './fields';
import { LookupListField, useCelestialBodySuggestions, useZodiacSuggestions } from './suggestions';
import { ELEMENT_OPTIONS } from './options';
import type { ListFieldName, MultiSelectFieldName } from './types';
import { FIELD_NOUNS } from './values';
import type { CorrespondenceField, CorrespondenceFieldsProps } from './types';

/**
 * An ingredient's correspondences: its elements, celestial bodies, zodiac signs and colours, in the
 * order they are shown in the entry form, the cupboard form and a variant's card.
 */
const CorrespondenceFields = ({
  workspaceId,
  prefix,
  pickOnly,
  hints,
  action,
}: CorrespondenceFieldsProps): ReactElement => {
  const at = (field: CorrespondenceField): string => (prefix ? `${prefix}.${field}` : field);
  // The path is one of the two shapes the field types name, built from a field and an optional variant.
  const listAt = (field: CorrespondenceField) => at(field) as ListFieldName;
  const beside = (field: CorrespondenceField) =>
    action && ((announce: (message: string) => void) => action(field, announce));
  return (
    <>
      {/* Several at once, in the order chosen; none chosen is the answer "none", so there is no
          None to choose. */}
      <MultiSelectField
        name={at('elements') as MultiSelectFieldName}
        label={FIELD_NOUNS.elements.label}
        hint={hints?.elements}
        placeholder="Add an Element"
        options={ELEMENT_OPTIONS}
        action={action?.('elements')}
      />
      {/* Each list but the colours suggests, from the curated vocabularies where there are some
          and from this coven and the compendium otherwise (claude-docs/components/ingredient-form.md,
          "Suggestion lists"). */}
      <LookupListField
        workspaceId={workspaceId}
        useSuggestions={useCelestialBodySuggestions}
        name={listAt('celestialBodies')}
        ordered
        pickOnly={pickOnly}
        legend={FIELD_NOUNS.celestialBodies.label}
        entry="Celestial Body"
        limit={LIST_ITEM_MAX_LENGTH}
        hint={hints?.celestialBodies}
        placeholder="Add a Body"
        action={beside('celestialBodies')}
      />
      <LookupListField
        workspaceId={workspaceId}
        useSuggestions={useZodiacSuggestions}
        name={listAt('zodiacSigns')}
        ordered
        pickOnly={pickOnly}
        legend={FIELD_NOUNS.zodiacSigns.label}
        entry="Zodiac Sign"
        limit={LIST_ITEM_MAX_LENGTH}
        hint={hints?.zodiacSigns}
        placeholder="Add a Sign"
        action={beside('zodiacSigns')}
      />
      <ListField
        name={listAt('colors')}
        ordered
        legend={FIELD_NOUNS.colors.label}
        entry="Colour"
        limit={LIST_ITEM_MAX_LENGTH}
        hint={hints?.colors}
        placeholder="Add a Colour"
        action={beside('colors')}
      />
    </>
  );
};

export default CorrespondenceFields;
