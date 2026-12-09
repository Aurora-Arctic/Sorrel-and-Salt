'use client';

import {
  type RefObject,
  type TransitionEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { prefersReducedMotion } from '@/lib/motion';
import type { Duplicate, Row, Held } from './types';

/** The slide's length; keep equal to `$skeleton-fade` in index.scss. */
const SLIDE_MS = 300;

/** The shapes' delay and fade, the CSS's $skeleton-delay and $skeleton-fade (index.scss), with room to spare: the net for a fade in whose end never came. */
const SKELETON_NET_MS = 200 + 300 + 250;

/** The slide with room to spare: the net for a transition that never ran, as use-slide.ts keeps one. */
const SLIDE_NET_MS = SLIDE_MS + 250;

const LEAVING_CLASS = 'ingredient-form__match--leaving';

const settleRows = (rows: readonly Row[]): Row[] =>
  rows.flatMap(({ match, phase }) => (phase === 'leaving' ? [] : [{ match, phase: 'present' }]));

/** The rows for a new answer, by place: a place beyond the last answer enters, one beyond this answer leaves holding what it had, a leaving one asked for again is back, and one showing another entry now keeps the old to fade out, unless the shapes cover the change. */
const rowsFor = (rows: readonly Row[], matches: readonly Duplicate[], covered = false): Row[] => [
  ...matches.map((match, place): Row => {
    const was = rows[place];
    if (!was) return { match, phase: 'entering' };
    if (was.phase === 'leaving') return { match, phase: 'present' };
    if (was.match.id === match.id) return { ...was, match };
    return covered ? { match, phase: was.phase } : { match, phase: was.phase, gone: was.match };
  }),
  ...rows.slice(matches.length).map((was): Row => ({ match: was.match, phase: 'leaving' })),
];

/**
 * Where the list's bottom will be once its leaving rows are gone: the foot
 * of its last row that stays. The leaving rows are the trailing ones, still
 * in the flow, so the list's own height is the one thing that moves.
 */
const settledHeightOf = (list: HTMLUListElement): number => {
  const staying = Array.from(list.children).filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement && !child.classList.contains(LEAVING_CLASS),
  );
  const last = staying[staying.length - 1];
  if (!last) return 0;
  // From the edges as drawn, with the row's own end margin, which the list's resting height holds
  // (claude-docs/components/ingredient-form.md, "The duplicate warning").
  return (
    last.getBoundingClientRect().bottom -
    list.getBoundingClientRect().top +
    parseFloat(getComputedStyle(last).marginBottom)
  );
};

/**
 * The list's rows as slots by place, and its slide between answers: a dropped row fades out as
 * the bottom slides up over it, a new row fades in as it slides down. Reduced motion settles at
 * once (claude-docs/components/ingredient-form.md, "The duplicate warning").
 */
export function useSlidingRows(
  matches: readonly Duplicate[],
  pending: boolean,
  listRef: RefObject<HTMLUListElement | null>,
): {
  rows: Row[];
  covered: boolean;
  onTransitionStart: (event: TransitionEvent<HTMLUListElement>) => void;
  onTransitionEnd: (event: TransitionEvent<HTMLUListElement>) => void;
} {
  const [rows, setRows] = useState<Row[]>([]);
  const [builtFor, setBuiltFor] = useState('');
  // Where the shapes are, by their own transition events: `fading` in, `in`, or off. An answer
  // back mid-fade waits, so the change is never seen (claude-docs/components/ingredient-form.md, "The duplicate warning").
  const [shapes, setShapes] = useState<'off' | 'fading' | 'in'>('off');
  const [held, setHeld] = useState<Held | null>(null);
  const key = matches.map((match) => match.id).join(' ');
  let holding = held;
  if (key !== (held?.key ?? builtFor)) {
    if (rows.length > 0 && shapes === 'fading') {
      holding = { matches, key };
      setHeld(holding);
    } else {
      setBuiltFor(key);
      setRows(rowsFor(rows, matches, shapes === 'in'));
      setHeld(null);
      holding = null;
    }
  }
  const covered = pending || holding !== null;

  const release = useCallback((answer: Held) => {
    setBuiltFor(answer.key);
    setRows((now) => rowsFor(now, answer.matches, true));
    setHeld(null);
  }, []);

  // The net for a fade in whose end never came.
  useEffect(() => {
    if (!held) return undefined;
    const timer = window.setTimeout(() => release(held), SKELETON_NET_MS);
    return () => window.clearTimeout(timer);
  }, [held, release]);

  // Read off the native event: React wraps only transitionend as a
  // TransitionEvent, so the start event's own propertyName is undefined.
  const shapesEvent = (event: TransitionEvent<HTMLUListElement>) =>
    event.nativeEvent.propertyName === 'opacity' &&
    event.target instanceof HTMLElement &&
    event.target.classList.contains('ingredient-form__shapes');
  const entering = rows.some((row) => row.phase === 'entering');
  const leaving = rows.some((row) => row.phase === 'leaving');
  const moving = rows.some((row) => row.phase !== 'present' || row.gone !== undefined);
  // The list's height at rest, measured each settled render, so a slide
  // starts from where the rows last stood; and the answer last slid for.
  const restHeight = useRef<number | null>(null);
  const slidFor = useRef('');
  // The height is let go only once the rows it slid for are settled, else the list jumps a frame
  // at its auto height at the very end.
  const sliding = useRef(false);

  const letGo = (list: HTMLUListElement) => {
    list.style.height = '';
    list.style.overflow = '';
    list.style.transition = '';
  };

  const settle = useCallback(() => {
    sliding.current = false;
    // With no row to take out, nothing moves when the height is let go now;
    // otherwise it is let go in the layout effect, after they are gone.
    if (listRef.current && !leaving) letGo(listRef.current);
    setRows(settleRows);
  }, [leaving, listRef]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) {
      restHeight.current = null;
      sliding.current = false;
      return;
    }
    if (!moving) {
      if (!sliding.current) letGo(list);
      restHeight.current = list.getBoundingClientRect().height;
      return;
    }
    if (slidFor.current === builtFor) return;
    slidFor.current = builtFor;
    const midSlide = list.style.height !== '';
    const now = list.getBoundingClientRect().height;
    // Mid-slide, from where it is; at rest, from where it was, since a new
    // row is already in the flow.
    const from = midSlide ? now : (restHeight.current ?? now);
    const to = settledHeightOf(list);
    // Every row leaving: the region closes round the whole notice instead (index.scss).
    if (to === 0) return;
    if (prefersReducedMotion() || Math.abs(from - to) < 0.5) {
      // Nothing to slide: the rows fade on their own, or, reduced, swap at
      // the next frame rather than in this effect.
      restHeight.current = to;
      if (!prefersReducedMotion()) return;
      const frame = window.requestAnimationFrame(settle);
      return () => window.cancelAnimationFrame(frame);
    }
    list.style.transition = 'none';
    list.style.height = `${from}px`;
    list.style.overflow = 'hidden';
    // A frame at the old height first, so that the new one is a transition.
    void list.offsetHeight;
    list.style.transition = `height ${SLIDE_MS}ms ease-in-out`;
    list.style.height = `${to}px`;
    sliding.current = true;
    restHeight.current = to;
  });

  useEffect(() => {
    if (!entering) return undefined;
    // A frame unseen first, so that the fade in is a transition.
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() =>
        setRows((now) =>
          now.map((row) => (row.phase === 'entering' ? { ...row, phase: 'present' } : row)),
        ),
      );
    });
    return () => {
      window.cancelAnimationFrame(outer);
      window.cancelAnimationFrame(inner);
    };
  }, [entering, rows]);

  useEffect(() => {
    if (!moving) return undefined;
    const net = window.setTimeout(settle, SLIDE_NET_MS);
    return () => window.clearTimeout(net);
  }, [moving, rows, settle]);

  return {
    rows,
    covered,
    onTransitionStart: (event) => {
      if (shapesEvent(event)) setShapes(covered ? 'fading' : 'off');
    },
    onTransitionEnd: (event) => {
      if (event.target === event.currentTarget && event.nativeEvent.propertyName === 'height')
        settle();
      if (shapesEvent(event)) {
        setShapes(covered ? 'in' : 'off');
        if (held && covered) release(held);
      }
    },
  };
}
