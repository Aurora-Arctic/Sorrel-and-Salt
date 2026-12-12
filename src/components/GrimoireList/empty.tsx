import type { Route } from 'next';
import type { ReactElement } from 'react';
import { publicGuidePath } from '../../lib/help-paths';
import { PendingLink } from '../../lib/navigation';
import { NO_MATCH_HINT } from '../../lib/text';
import { NEW_SPELL_TITLE } from '../AppShell/add-href';
import EmptyState from '../EmptyState';
import { buildSearchSentence } from '../IngredientSearch/sentence';
import type { EmptyGrimoireProps } from './types';

// What a grimoire tab draws with no card, as a named status region: No Spells (No Drafts on the Drafts tab) or No
// Matches. An empty tab tells an observer, who has no New Spell, which roles can write one, and links the Grimoire
// guide (claude-docs/components/grimoire-list.md).

// The Grimoire guide's slug is its title's (src/db/seed/help-content/articles.ts).
const GRIMOIRE_GUIDE = publicGuidePath('grimoire') as Route;

// The Spells tab's opening sentence, and for a writer the button it points at (an observer has none).
const blankPages = (canCreate: boolean): string =>
  canCreate
    ? `The pages are blank. Add your first spell with ${NEW_SPELL_TITLE}.`
    : 'The pages are blank.';

const EmptyGrimoire = ({ status, filter, canCreate, path }: EmptyGrimoireProps): ReactElement => {
  const { hasFilter } = buildSearchSentence({ filter, total: 0 });
  if (!hasFilter) {
    const drafts = status === 'draft';
    return (
      <EmptyState
        label={drafts ? 'No Drafts' : 'No Spells'}
        detail={canCreate ? undefined : 'A Practitioner or Steward of this coven can write them.'}
        action={<PendingLink href={GRIMOIRE_GUIDE}>Learn More</PendingLink>}
      >
        {drafts
          ? 'There are no spells still seeking their meaning: no drafts await you.'
          : blankPages(canCreate)}
      </EmptyState>
    );
  }
  return (
    <EmptyState
      label="No Matches"
      size="compact"
      action={
        <PendingLink href={path} className="btn btn--quiet">
          Clear Filters
        </PendingLink>
      }
    >
      {NO_MATCH_HINT}
    </EmptyState>
  );
};

export default EmptyGrimoire;
