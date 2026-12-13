'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDebouncedValue } from '../../lib/debounce';
import { graphqlQuery } from '../../lib/graphql-client';
import { cutText } from '../../lib/search-cut';
import { TITLE_MAX_LENGTH } from '../../lib/text-limits';
import { PossibleDuplicatesDocument, CompendiumMatchesDocument } from './documents';
import type { Duplicate, DuplicateWarning } from './types';

/** Exact matches a question names: more than a handful of one name is not a choice a person makes. */
const EXACT_ROWS = 5;

const DUPLICATE_ROWS = 3;

/** The shortest name the field asks about: one letter resembles half the compendium. */
const MIN_ASKED = 2;

const lookup = (workspaceId: string | null, name: string) =>
  graphqlQuery(PossibleDuplicatesDocument, { workspaceId, name, first: DUPLICATE_ROWS });

/**
 * The warning for the name as typed: its matches, whether a save is held on them, and a save's
 * `check` and `dismiss`. A null coven asks the compendium alone; `omit` is the entry being edited
 * (claude-docs/components/ingredient-form.md, "The duplicate warning").
 */
export function useDuplicateWarning(
  workspaceId: string | null,
  text: string,
  omit?: string,
  opened = '',
): DuplicateWarning {
  const client = useQueryClient();
  const typed = text.trim();
  const asked = cutText(typed, TITLE_MAX_LENGTH).text;
  // Typed in since the form opened: set during render, as React allows for a
  // component's own state, so the first keystroke already asks. A save moving
  // `opened` on to the name typed keeps it, so a list showing stays showing.
  const [baseline, setBaseline] = useState(opened);
  const [edited, setEdited] = useState(false);
  if (baseline !== opened) {
    setBaseline(opened);
  } else if (!edited && typed !== opened.trim()) {
    setEdited(true);
  }
  const untouched = !edited && typed === opened.trim();
  const name = useDebouncedValue(untouched || typed.length < MIN_ASKED ? '' : asked);
  const { data, isFetching } = useQuery({
    ...lookup(workspaceId, name),
    enabled: name !== '',
    placeholderData: keepPreviousData,
    // A lookup that fails warns of nothing; it never takes the form down.
    throwOnError: false,
  });
  // By id rather than by name: a longer name finding the same entries warns
  // of nothing new, and one finding a new entry does.
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  // The name a save was held on. Another name lifts the hold, so a match
  // arriving as it is typed never takes the focus; its save asks again.
  const [heldFor, setHeldFor] = useState<string | null>(null);
  const [exact, setExact] = useState<Duplicate[]>([]);
  const matches =
    name === ''
      ? []
      : (data?.possibleDuplicates.edges.flatMap(({ node }) => (node.id === omit ? [] : node)) ??
        []);
  const shown = matches.filter((match) => !dismissed.has(match.id));

  const check = async (value: string): Promise<boolean> => {
    const sending = value.trim();
    if (sending === '' || (!edited && sending === opened.trim())) return false;
    let found: Duplicate[];
    try {
      const answer = await client.fetchQuery(lookup(workspaceId, sending));
      found = answer.possibleDuplicates.edges.flatMap(({ node }) => (node.id === omit ? [] : node));
    } catch {
      return false;
    }
    let same: Duplicate[] = [];
    if (workspaceId !== null) {
      try {
        const answer = await client.fetchQuery(
          graphqlQuery(CompendiumMatchesDocument, {
            workspaceId,
            name: sending,
            first: EXACT_ROWS,
          }),
        );
        same = answer.compendiumMatches.edges
          .map(({ node }) => node)
          .filter((match) => !dismissed.has(match.id));
      } catch {
        same = [];
      }
    }
    const holds = same.length > 0 || found.some((match) => !dismissed.has(match.id));
    if (holds) {
      setExact(same);
      setHeldFor(sending);
    }
    return holds;
  };

  const dismiss = () => {
    setDismissed(
      new Set([...dismissed, ...shown.map((match) => match.id), ...exact.map((match) => match.id)]),
    );
    setHeldFor(null);
    setExact([]);
  };

  /**
   * After a match's + has added it: every lookup of both kinds is asked again, since the cached
   * answers still say the coven lacks it (claude-docs/components/ingredient-form.md, "The duplicate warning").
   */
  const added = async (id: string): Promise<void> => {
    setExact((now) =>
      now.map((match) => (match.id === id ? { ...match, inCupboard: true } : match)),
    );
    // By the operation's name, the first part of every key graphqlQuery makes.
    await Promise.all(
      ['PossibleDuplicates', 'CompendiumMatches'].map((name) =>
        client.invalidateQueries({ queryKey: [name] }),
      ),
    );
  };

  return {
    shown: untouched ? [] : shown,
    // A new name's answer on its way while the last name's list still shows
    // (keepPreviousData), so the field can say the list is about to change.
    pending: !untouched && name !== '' && isFetching,
    blocking: !untouched && heldFor === typed && shown.length > 0,
    exact: !untouched && heldFor === typed ? exact : [],
    check,
    dismiss,
    added,
  };
}
