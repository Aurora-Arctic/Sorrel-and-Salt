'use client';

import { FADE_LIMIT_MS, prefersReducedMotion } from '@/lib/motion';
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type SyntheticEvent,
  type TransitionEvent,
  type UIEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { escapeKeyHandler, useDismiss } from '../../lib/use-dismiss';
import { useHydrated } from '../../lib/hydrated';
import { opensElsewhere } from '../../lib/opens-elsewhere';
import { useMediaQuery } from '../../lib/use-media-query';
import { useSlide } from '../../lib/use-slide';
import CloseButton from '../CloseButton';
import { holdPage } from '../Modal/page-hold';
import { FacetCount } from './facet-count';
import type { FacetShellProps } from './types';
import { cx } from '@/lib/class-names';

const FILTERS_TITLE = 'Filters';

// The Filters button and the panel it opens, a native `<dialog>`: `show()` from the tablet width
// up, `showModal()` below it. Before the script it is drawn inline and open, and every control
// submits through the GET form (claude-docs/components/facet-panel.md).

/** The tablet width and up, where the panel drops down over the results instead of being a sheet. Repeats `$shell-tablet-width` (`_variables.scss`), as a script cannot read Sass; a test fails if the two part. */
export const WIDE = '(min-width: 56rem)';

export function FacetShell({
  count,
  clearHref,
  onApply,
  onClear,
  className,
  children,
}: FacetShellProps): ReactElement {
  const hydrated = useHydrated();
  const id = useId();
  const titleId = `${id}-title`;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const modal = useRef(false);
  // Holds the page still while the sheet is a modal dialog (Modal/page-hold.ts).
  const release = useRef<(() => void) | null>(null);
  const letGo = () => {
    release.current?.();
    release.current = null;
  };
  const slide = useSlide('facet-panel__clip');
  // The sheet sliding out: it stays open, with `is-closing` on it, until the slide ends.
  const [leaving, setLeaving] = useState(false);

  // Focus goes back to the button when it was inside the panel, so that a closing panel
  // never leaves it on a control that is about to disappear.
  const returnFocus = () => {
    const dialog = dialogRef.current;
    if (dialog && dialog.contains(document.activeElement)) buttonRef.current?.focus();
  };
  // The panel shuts and what was changed in it is applied once, whichever way it shuts. Nothing
  // happens when it is already shut. `snap` shuts with no motion; otherwise the sheet slides out
  // right and the panel up, and motion turned down (or no way to ask) closes either at once.
  const leave = () => {
    if (!modal.current || prefersReducedMotion()) {
      slide.close(modal.current);
      return;
    }
    setLeaving(true);
  };
  const finishLeaving = () => {
    setLeaving(false);
    slide.close(true);
  };
  const shut = (snap: boolean) => {
    if (!slide.shown) return;
    if (snap) {
      setLeaving(false);
      onApply?.();
      returnFocus();
      slide.close(true);
      return;
    }
    if (leaving) return;
    onApply?.();
    returnFocus();
    leave();
  };
  const dismiss = () => shut(false);
  const closeOnSubmit = () => {
    returnFocus();
    leave();
  };
  const clear = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!onClear || opensElsewhere(event)) return;
    event.preventDefault();
    onClear();
    if (slide.shown) closeOnSubmit();
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !hydrated) return;
    if (slide.shown && !dialog.open) {
      if (modal.current) {
        // Measured before showModal(), while the page's scrollbar is still there to be replaced.
        release.current ??= holdPage();
        dialog.showModal();
      } else dialog.show();
      dialog.focus({ preventScroll: true });
    } else if (slide.state === 'closed' && dialog.open) {
      returnFocus();
      dialog.close();
    }
    if (!dialog.open) letGo();
  });

  useEffect(() => letGo, []);

  // The net for a slide whose end the browser never reports.
  useEffect(() => {
    if (!leaving) return undefined;
    const limit = setTimeout(finishLeaving, FADE_LIMIT_MS);
    return () => clearTimeout(limit);
  });

  useDismiss({
    active: slide.shown,
    inside: (target) =>
      modal.current ||
      Boolean(dialogRef.current?.contains(target)) ||
      (target instanceof Element &&
        target.closest('.facet-panel__button, .facet-panel__clear') !== null),
    onOutsidePress: dismiss,
  });

  // The sheet's backdrop belongs to the dialog itself, so a press that lands on the dialog and
  // not on anything in it is a press on the backdrop.
  // The sheet's own Escape would close it at once; it goes through the slide instead.
  const onCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    if (!modal.current) return;
    event.preventDefault();
    dismiss();
  };

  const onSlideEnd = (event: TransitionEvent<HTMLDialogElement>) => {
    if (leaving && event.target === event.currentTarget && event.propertyName === 'transform') {
      finishLeaving();
    }
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDialogElement>) => {
    if (modal.current && event.target === event.currentTarget) dismiss();
  };

  // Crossing the tablet width swaps the panel's kind (an overlay for a sheet), so it shuts.
  const wide = useMediaQuery(WIDE, () => shut(true));

  const toggle = () => {
    if (slide.shown) {
      dismiss();
      return;
    }
    modal.current = !wide;
    slide.open();
  };

  // An Escape a combobox popup used to close itself is not the panel's (`skipHandled`); a modal
  // sheet's own Escape is the browser's, which ends in `onClose`.
  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) =>
    escapeKeyHandler<KeyboardEvent<HTMLDialogElement>>(dismiss, {
      active: !modal.current,
      skipHandled: true,
    })(event);

  // The clip never scrolls: a focus moving into a hidden part of it would otherwise shift
  // the panel out of its slide.
  const onScroll = (event: UIEvent<HTMLElement>) => {
    event.currentTarget.scrollTop = 0;
  };

  const filtersLabel = (
    <>
      Filters
      {count > 0 && <FacetCount count={count} />}
    </>
  );
  const clip = hydrated ? slide.className : 'facet-panel__clip facet-panel__clip--open';

  return (
    <>
      {hydrated ? (
        <button
          ref={buttonRef}
          type="button"
          className="btn facet-panel__button"
          aria-expanded={slide.shown}
          aria-controls={id}
          onClick={toggle}
        >
          {filtersLabel}
        </button>
      ) : (
        <a className="btn facet-panel__button" href={`#${id}`}>
          {filtersLabel}
        </a>
      )}
      {count > 0 && (
        <a href={clearHref} className="facet-panel__clear" onClick={clear}>
          Clear All
        </a>
      )}
      <dialog
        ref={dialogRef}
        id={id}
        className={cx(
          'facet-panel facet-panel--compact',
          !hydrated && 'facet-panel--static',
          leaving && 'is-closing',
          className,
        )}
        tabIndex={-1}
        data-tip-boundary=""
        aria-label={FILTERS_TITLE}
        open={!hydrated}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onCancel={onCancel}
        onTransitionEnd={onSlideEnd}
        onClose={() => shut(true)}
      >
        <div
          className={clip}
          style={slide.style}
          onTransitionEnd={slide.onTransitionEnd}
          onScroll={onScroll}
        >
          <div className="facet-panel__inner">
            <div className="facet-panel__pad">
              <div className="facet-panel__head">
                <h2 id={titleId} className="facet-panel__title">
                  {FILTERS_TITLE}
                </h2>
                <CloseButton className="facet-panel__phone-only" onClick={dismiss} />
              </div>

              {children}

              <div className="facet-panel__foot">
                <button type="submit" className="btn btn--solid" onClick={closeOnSubmit}>
                  Apply Filters
                </button>
                <button
                  type="button"
                  className="btn btn--quiet facet-panel__phone-only"
                  onClick={dismiss}
                >
                  Close
                </button>
                <a href={clearHref} className="facet-panel__foot-clear" onClick={clear}>
                  Clear All
                </a>
              </div>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
