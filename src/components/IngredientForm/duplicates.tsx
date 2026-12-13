'use client';

import { TITLE_MAX_LENGTH } from '@/lib/text-limits';
import NewTabHint from '@/components/LinkHint/new-tab-hint';
import {
  type MouseEvent,
  type ReactElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { TextField } from '../Field';
import { ADDED_HOLD_MS } from '../AddIcon';
import { useAnnounce } from '../ClickFeedback/status-region';
import { MysticEyeIcon, PlusIcon, QuickLookButton } from '../IconTip';
import { cardName } from '../../lib/ingredient-name';
import DetailsLink from '../IngredientEntry/details-link';
import Notice from '../Notice';
import { LazyDuplicateQuickLook as DuplicateQuickLook } from './lazy-quick-look';
import { MatchList, PlusChoice, isHeld, sentenceFor, titleOf } from './match-list';
import { useSlidingRows } from './use-sliding-rows';
// The +'s look is the card's plus's, so its stylesheet; not AddIcon itself, which sends its own
// add where this one hands the entry to the form.
import type { Duplicate, IngredientFormValues, NameFieldProps, Choice, PlusPhase } from './types';

// The "did you mean": once typing settles the name asks `possibleDuplicates`, and each near match
// is listed under the field with a + or an eye. A save is held while a match shows; an edit's never
// is (claude-docs/components/ingredient-form.md, "The duplicate warning").

export function NameField({
  warning,
  hrefOf,
  onUse,
  quickLookOf,
  workspaceId,
  workspaceName,
  holds = true,
  ref,
}: NameFieldProps): ReactElement {
  const announce = useAnnounce();
  const [looking, setLooking] = useState<Duplicate | null>(null);
  const region = useRef<HTMLDivElement>(null);
  const nameInput = (): HTMLElement | null => {
    const field = region.current?.closest('form')?.elements.namedItem('name');
    return field instanceof HTMLInputElement ? field : null;
  };
  const { shown, blocking, exact, pending } = warning;
  // The save is held on a compendium entry of the very name typed: a question
  // rather than a warning, answered by using the entry or creating anyway.
  const asking = blocking && exact.length > 0;
  const warningId = useId();
  const listed = asking ? exact : shown;
  // Two groups where there is a cupboard: what the coven holds, then the compendium alone, each in
  // the answer's order. The admin's form has no coven, so its matches stand in one list.
  const grouped = onUse !== undefined;
  const covenList = useRef<HTMLUListElement>(null);
  const compendiumList = useRef<HTMLUListElement>(null);
  const coven = useSlidingRows(grouped ? listed.filter(isHeld) : listed, pending, covenList);
  const compendium = useSlidingRows(
    grouped ? listed.filter((match) => !isHeld(match)) : [],
    pending,
    compendiumList,
  );
  const rows = [...coven.rows, ...compendium.rows];
  const drawn = rows.length > 0;
  const open = rows.some((row) => row.phase !== 'leaving');

  // Each +'s add, by entry: the check holds, then the eye,
  // then the row moves under In This Coven, the region busy while it does. The + buttons by entry,
  // so the focus follows from one to the eye in its new row.
  const [phases, setPhases] = useState<ReadonlyMap<string, PlusPhase>>(new Map());
  const setPhase = (id: string, phase: PlusPhase | undefined) =>
    setPhases((now) => {
      const next = new Map(now);
      if (phase === undefined) next.delete(id);
      else next.set(id, phase);
      return next;
    });
  const pluses = useRef(new Map<string, HTMLButtonElement>());
  const following = useRef<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const holdTimers = useRef(new Set<number>());
  useEffect(() => {
    const timers = holdTimers.current;
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);
  const sliding = rows.some((row) => row.phase !== 'present' || row.gone !== undefined);
  if (moving !== null && !refreshing && !pending && !sliding) {
    setMoving(null);
    setPhase(moving, undefined);
  }

  const add = async (match: Duplicate): Promise<void> => {
    if (!onUse) return;
    setPhase(match.id, 'busy');
    const added = (await onUse(match)) === true;
    if (!added) {
      setPhase(match.id, undefined);
      return;
    }
    setPhase(match.id, 'added');
    announce(`Added to ${workspaceName ?? 'My Ingredients'}.`);
    const timer = window.setTimeout(() => {
      holdTimers.current.delete(timer);
      setPhase(match.id, 'eye');
    }, ADDED_HOLD_MS);
    holdTimers.current.add(timer);
  };

  const move = async (id: string): Promise<void> => {
    // The focus follows only from the + itself, and only if it is still there when the row moves.
    following.current = document.activeElement === pluses.current.get(id) ? id : null;
    setMoving(id);
    setRefreshing(true);
    try {
      await warning.added(id);
    } finally {
      setRefreshing(false);
    }
  };

  // The focus follows from the + to the eye of its new row once both are in the page, or once the
  // + has gone with the focus on it; the move over, it follows no more.
  const eyes = useRef(new Map<string, HTMLButtonElement>());
  useLayoutEffect(() => {
    const id = following.current;
    if (id === null) return;
    const eye = eyes.current.get(id);
    const was = document.activeElement;
    if (
      eye?.isConnected &&
      (was === pluses.current.get(id) || was === null || was === document.body)
    ) {
      following.current = null;
      eye.focus();
    } else if (moving === null) following.current = null;
  });

  const choiceFor = (match: Duplicate): Choice | null => {
    const look = quickLookOf?.(match);
    if (look)
      return {
        control: <DetailsLink opens={look} name={cardName(match.name, match.canonicalName)} />,
        ghost: (
          <span className="icon-tip__look">
            <MysticEyeIcon />
          </span>
        ),
        shape: 'icon',
      };
    if (workspaceId !== undefined && isHeld(match))
      return {
        control: (
          <QuickLookButton
            ref={(node) => {
              if (node) eyes.current.set(match.id, node);
            }}
            name={cardName(match.name, match.canonicalName)}
            onClick={() => setLooking(match)}
          />
        ),
        ghost: (
          <span className="icon-tip__look">
            <MysticEyeIcon />
          </span>
        ),
        shape: 'icon',
      };
    if (!onUse || !match.isGlobal) return null;
    if (!match.inCupboard) {
      const phase = phases.get(match.id);
      return {
        control: (
          <PlusChoice
            match={match}
            phase={phase}
            onAdd={() => void add(match)}
            onLook={() => setLooking(match)}
            onShown={() => void move(match.id)}
            buttonRef={(node) => {
              if (node) pluses.current.set(match.id, node);
              else if (pluses.current.get(match.id)?.isConnected === false)
                pluses.current.delete(match.id);
            }}
          />
        ),
        ghost:
          phase === 'eye' ? (
            <span className="icon-tip__look">
              <MysticEyeIcon />
            </span>
          ) : (
            <span className="add-icon">
              <PlusIcon />
            </span>
          ),
        shape: 'icon',
      };
    }
    return null;
  };

  const linkTo = (match: Duplicate): ReactElement => (
    <a
      className="ingredient-form__title"
      href={hrefOf(match)}
      target="_blank"
      rel="noopener noreferrer"
    >
      {titleOf(match)}
      <NewTabHint />
    </a>
  );

  const dismiss = (event: MouseEvent<HTMLButtonElement>) => {
    // The pressed button is about to go, so the name takes the focus first:
    // through the form at once, where setFocus would wait a tick on the body.
    const field = event.currentTarget.form?.elements.namedItem('name');
    if (field instanceof HTMLInputElement) field.focus();
    warning.dismiss();
  };

  return (
    <>
      <TextField<IngredientFormValues>
        name="name"
        label="Name"
        limit={TITLE_MAX_LENGTH}
        autoComplete="off"
        required
        placeholder="Add a Name"
        describedBy={shown.length > 0 ? warningId : undefined}
        invalid={blocking}
        // The one sign of a lookup out: the region below draws nothing until an
        // answer has something to show.
        busy={pending}
        after={
          // Always in the page, as a live region must be to be heard. A status written out, as an
          // `<output>` would hold phrasing content alone, and the notice inside takes no role of its
          // own (claude-docs/components/notice.md).
          <div
            ref={region}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- this live region holds block content, which an output element would restyle
            role="status"
            className={`ingredient-form__duplicates${open ? ' ingredient-form__duplicates--open' : ''}`}
            aria-label="Possible Duplicates"
            aria-busy={pending || moving !== null || undefined}
          >
            {/* The region opens by height round its notice, which fades in. */}
            <div className="ingredient-form__duplicates-inner">
              {drawn && (
                <Notice kind={blocking ? 'error' : 'warn'} block inRegion>
                  {/* The id sits on the whole block, so the button it describes is read with the
                  names. Plain anchors, since the caller hands back a plain string, in a new tab so
                  the form's unsaved changes stay. Both stay mounted for the skeleton's fade
                  (claude-docs/components/ingredient-form.md, "The duplicate warning"). */}
                  <div id={warningId} className="ingredient-form__matches">
                    <p>{sentenceFor(blocking, asking, exact.length)}</p>
                    <MatchList
                      slide={coven}
                      list={covenList}
                      heading={grouped ? 'In This Coven' : undefined}
                      choiceFor={choiceFor}
                      linkTo={linkTo}
                    />
                    <MatchList
                      slide={compendium}
                      list={compendiumList}
                      heading="In the Compendium"
                      choiceFor={choiceFor}
                      linkTo={linkTo}
                    />
                  </div>
                  {/* One Create Anyway under either list, in the accent outline at the medium size,
                  described by the warning so the focus says why. None on an edit's warning. */}
                  {(asking || holds) && (
                    <button
                      ref={ref}
                      type="button"
                      className="btn btn--medium"
                      aria-describedby={warningId}
                      onClick={dismiss}
                    >
                      Create Anyway
                    </button>
                  )}
                </Notice>
              )}
            </div>
          </div>
        }
      />
      {/* Outside the live region, which would read the details out as a status.
        The focus goes back to the eye that opened it, or, with its row gone
        under a new answer, to the name. */}
      {looking && workspaceId !== undefined && (
        <DuplicateQuickLook
          id={looking.id}
          entry={looking}
          workspaceId={workspaceId}
          pageHref={hrefOf(looking)}
          onClose={() => setLooking(null)}
          returnTo={nameInput}
        />
      )}
    </>
  );
}
