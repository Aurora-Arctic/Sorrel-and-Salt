'use client';

import { type ReactElement, type RefObject, useEffect, useId } from 'react';
import { ADD } from '../AddIcon/wording';
import { useFade } from '../ClickFeedback/fade';
import { bracketedName, cardName } from '../../lib/ingredient-name';
import { plural } from '@/lib/text';
import AddGlyph from '../AddIcon/glyph';
import IconTip from '../IconTip';
import type { useSlidingRows } from './use-sliding-rows';
import type { Duplicate, Choice, PlusPhase } from './types';

export const titleOf = ({ name, canonicalName }: Duplicate) => bracketedName(name, canonicalName);

/**
 * What the notice says. Colour alone must not mark a held save, so the words
 * change with the state: a question while typing, then, once Save was pressed
 * and held, that the save waits and why.
 */
export function sentenceFor(blocking: boolean, asking: boolean, exactCount: number): string {
  if (asking) {
    return `The Compendium already has ${plural(exactCount, 'an entry', 'entries')} of this name.`;
  }
  return blocking
    ? 'Your save is on hold, as these entries have a similar name. Check them, or create this one anyway.'
    : 'Did you mean one of these?';
}

export const isHeld = (match: Duplicate): boolean => !match.isGlobal || match.inCupboard === true;

/**
 * One list of the warning's matches, sliding between answers on its own (`useSlidingRows`), drawn
 * while it has a row, the leaving ones too. A `heading` names the list, an `h4` beneath the form's
 * Identity `h3` (claude-docs/components/ingredient-form.md, "The duplicate warning").
 */
export function MatchList({
  slide,
  list,
  heading,
  choiceFor,
  linkTo,
}: {
  slide: ReturnType<typeof useSlidingRows>;
  list: RefObject<HTMLUListElement | null>;
  heading?: string;
  choiceFor: (match: Duplicate) => Choice | null;
  linkTo: (match: Duplicate) => ReactElement;
}): ReactElement | null {
  const headingId = useId();
  if (slide.rows.length === 0) return null;
  const items = (
    <ul
      ref={list}
      aria-labelledby={heading === undefined ? undefined : headingId}
      onTransitionStart={slide.onTransitionStart}
      onTransitionEnd={slide.onTransitionEnd}
    >
      {/* Keyed by place, not entry: a new answer then changes
          each row under its shapes and every row fades back
          together, where a new entry's row would mount drawn
          beside a surviving one fading in. A row leaving is
          out of the accessibility tree at once. */}
      {slide.rows.map(({ match, phase, gone }, place) => {
        const choice = choiceFor(match);
        const classes = ['ingredient-form__match'];
        if (phase !== 'present') classes.push(`ingredient-form__match--${phase}`);
        if (slide.covered) classes.push('ingredient-form__match--pending');
        return (
          <li
            key={place}
            className={classes.join(' ')}
            aria-hidden={phase === 'leaving' || undefined}
          >
            <div className="ingredient-form__body">
              {/* Keyed by entry, so another entry's row fades in
                  afresh, over the last one's fading out as text
                  alone: nothing in it to press. */}
              <span
                key={match.id}
                className={`ingredient-form__row${gone ? ' ingredient-form__row--arriving' : ''}`}
              >
                {linkTo(match)}
                {choice?.control}
              </span>
              {gone && (
                <span
                  // Keyed too: a third entry within the fade
                  // then starts a fresh fade out of the second,
                  // rather than taking over one already done.
                  key={gone.id}
                  className="ingredient-form__row ingredient-form__row--gone"
                  aria-hidden="true"
                >
                  <span className="ingredient-form__was">{titleOf(gone)}</span>
                  {choiceFor(gone)?.ghost}
                </span>
              )}
              <span className="ingredient-form__shapes" aria-hidden="true">
                <span className="ingredient-form__shape" />
                {choice && (
                  <span
                    className={`ingredient-form__shape ingredient-form__shape--${choice.shape}`}
                  />
                )}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
  if (heading === undefined) return items;
  // Open once a row is in, so a group's first frame, its rows still
  // entering, is closed and the opening is a transition.
  const open = slide.rows.some((row) => row.phase === 'present');
  return (
    <div className={`ingredient-form__group${open ? ' ingredient-form__group--open' : ''}`}>
      <div className="ingredient-form__group-inner">
        <h4 id={headingId} className="ingredient-form__group-heading">
          {heading}
        </h4>
        {items}
      </div>
    </div>
  );
}

/**
 * The + of a compendium match the coven does not hold, and the Quick Look eye it becomes once the
 * add has worked: one button throughout, so the focus stays on it. It shows the spinner, then
 * AddIcon's check held `ADDED_HOLD_MS`, then the eye; `onShown` then asks for the row to move.
 */
export function PlusChoice({
  match,
  phase,
  onAdd,
  onLook,
  onShown,
  buttonRef,
}: {
  match: Duplicate;
  phase: PlusPhase | undefined;
  onAdd: () => void;
  onLook: () => void;
  onShown: () => void;
  buttonRef: (node: HTMLButtonElement | null) => void;
}): ReactElement {
  const name = cardName(match.name, match.canonicalName);
  const label = `${ADD}: ${name}`;
  const fade = useFade(phase === 'added');
  const eye = phase === 'eye';
  const state = phase === 'added' ? 'added' : fade.closing ? 'returning' : undefined;
  const shown = eye && !fade.closing;
  useEffect(() => {
    if (shown) onShown();
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once per eye: onShown is a fresh closure each render.
  }, [shown]);
  const busy = phase === 'busy';
  const glyph = (
    <AddGlyph
      state={state}
      busy={busy}
      onFaded={fade.onAnimationEnd}
      rest={eye || state ? 'eye' : 'plus'}
    />
  );
  return (
    <IconTip tip={eye ? 'Quick Look' : label}>
      <button
        ref={buttonRef}
        type="button"
        className={eye ? 'icon-tip__look' : 'add-icon'}
        data-state={state}
        aria-busy={busy || undefined}
        aria-disabled={busy || phase === 'added' || undefined}
        onClick={() => {
          if (eye) onLook();
          else if (phase === undefined) onAdd();
        }}
      >
        {glyph}
        <span className="visually-hidden">{eye ? `Quick Look ${name}` : label}</span>
      </button>
    </IconTip>
  );
}
