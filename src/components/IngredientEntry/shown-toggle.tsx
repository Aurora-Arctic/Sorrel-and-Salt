'use client';

import type { ReactElement } from 'react';
import { graphql } from '@/lib/graphql-document';
import { graphqlRequest } from '../../lib/graphql-client';
import { notDone } from '../../lib/graphql-failure';
import ShownSwitch from '../ShownSwitch';
import type { ShownToggleProps } from './types';

export const ENTRY_NOT_SHOWN = notDone('The entry', 'shown');
export const ENTRY_NOT_HIDDEN = notDone('The entry', 'hidden');

const SetCompendiumEntryShownDocument = graphql(`
  mutation SetCompendiumEntryShown($id: ID!, $shown: Boolean!) {
    setCompendiumEntryShown(id: $id, shown: $shown) {
      id
    }
  }
`);

/** The shown switch for a compendium entry: saves to the entry, or reports the press when `onChange` is given. */
export default function ShownToggle({
  ingredientId,
  shown,
  onChange,
  name,
  label,
  accessibleName,
}: ShownToggleProps): ReactElement {
  return (
    <ShownSwitch
      shown={shown}
      onChange={onChange}
      failure={(on) => (on ? ENTRY_NOT_SHOWN : ENTRY_NOT_HIDDEN)}
      save={
        ingredientId === undefined
          ? undefined
          : async (next) => {
              await graphqlRequest(SetCompendiumEntryShownDocument, {
                id: ingredientId,
                shown: next,
              });
            }
      }
      tip={(on) => (on ? 'Shown in the Compendium' : 'Hidden in the Compendium')}
      announcement={(on) =>
        on ? 'Shown in the public Compendium.' : 'Hidden from the public Compendium.'
      }
      label={label}
      accessibleName={accessibleName ?? `Shown in Compendium: ${name}`}
    />
  );
}
