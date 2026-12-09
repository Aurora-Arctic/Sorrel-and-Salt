import type { AriaRole, HTMLAttributes, Ref, RefObject } from 'react';
import type { Placement } from '@floating-ui/react-dom';

import type { CSSProperties, ReactNode } from 'react';

export interface InfoTipProps {
  /** The tip's id: a field lists it in `aria-describedby`, so the text is read with the field. */
  id: string;
  label: string;
  children: ReactNode;
}

interface TipTiming {
  openDelayMs?: number;
  closeDelayMs?: number;
}

export interface TipOptions extends TipTiming {
  /** The element the bubble is placed against when it is not the anchor; `placement` is then used as given. */
  reference?: Element | null;
  /** Anchor to bubble, in pixels. */
  gapPx?: number;
  /** The bubble is as wide as its reference, or this, whichever is wider. */
  minWidthPx?: number;
  /** A press can pin it open (`toggle`), and it stays open while focus is inside its anchor. */
  pinnable?: boolean;
  /** Called after Escape closes it. */
  onEscape?: () => void;
}

export interface Tip {
  open: boolean;
  /** Opens it at once, cancelling a pending open or close: focus and a tap. */
  show: () => void;
  showSoon: () => void;
  hide: () => void;
  hideSoon: () => void;
  /** Pins it open, or closes it if pinned: a press on a pinnable tip's button. */
  toggle: () => void;
  /** Lets go of a pin without closing: focus leaving a pinnable tip. */
  unpin: () => void;
  anchor: (element: HTMLElement | null) => void;
  bubble: (element: HTMLElement | null) => void;
  bubbleStyle: CSSProperties;
}

/** What a trigger inside the anchor calls. */
export interface TipControls {
  open: boolean;
  /** Opens it at once: focus and a tap. */
  show: () => void;
  hide: () => void;
  /** Pins it open, or closes it if pinned (a `pinnable` anchor). */
  toggle: () => void;
}

export interface TipAnchorProps extends TipOptions {
  /** The anchor's class. */
  className: string;
  /** The bubble's class; the open state adds `is-open`. */
  bubbleClass: string;
  /** What the bubble says. Left out, the anchor takes no pointer and draws no bubble. */
  bubble?: ReactNode | ((tip: TipControls) => ReactNode);
  bubbleId?: string;
  /** The bubble's role; `tooltip` unless asked. `none` draws it hidden from assistive technology, with no role. */
  bubbleRole?: AriaRole | 'none';
  /** Re-keys the bubble when it changes, so a screen reader reads it again. */
  bubbleKey?: string | number;
  bubbleProps?: Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'id' | 'role' | 'style'>;
  /** Keeps the bubble shut while true, as when the thing it describes is itself open. */
  suppressed?: boolean;
  canOpen?: () => boolean;
  placement?: Placement;
  as?: 'span' | 'div';
  /** Filled with the anchor element. */
  anchorRef?: Ref<HTMLElement>;
  /** Filled with the controls, for a trigger that sits outside the anchor. */
  handle?: Ref<TipControls>;
  /** Where focus goes when Escape closes a pinnable tip. */
  returnFocusTo?: RefObject<HTMLElement | null>;
  children: ReactNode | ((tip: TipControls) => ReactNode);
}
