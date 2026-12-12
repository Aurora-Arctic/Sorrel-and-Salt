import type { CSSProperties } from 'react';

import type { AnimationEvent } from 'react';

import type { ReactNode, Ref, RefCallback } from 'react';

export interface ClickFeedbackOptions {
  name: string;
  /** Also filled with the control, for a caller that keeps it (focus return). */
  ref?: Ref<HTMLElement>;
}

export interface ClickFeedback {
  anchorRef: RefCallback<HTMLElement>;
  report: (message: string | undefined) => void;
  /** Says a sentence in the page's status region; does nothing without one. */
  announce: (text: string) => void;
  feedback: ReactNode;
}

export type Announce = (text: string) => void;

export interface Fade {
  drawn: boolean;
  /** Fading out: drawn, but no longer shown. */
  closing: boolean;
  onAnimationEnd: (event: AnimationEvent<HTMLElement>) => void;
}

export interface Placed {
  setFloating: (node: HTMLElement | null) => void;
  style: CSSProperties;
  placed: boolean;
}

export interface Said {
  text: string;
  count: number;
}

export interface GuardedActionOptions {
  /** The control's name, which the failure callout reads. */
  name: string;
  /** Resolves with a failure sentence to report, or with nothing on success; a throw is reported through `failureMessage`. */
  action: () => Promise<string | void>;
  /** Drops the busy state when the action succeeds too; by default a success stays busy until the page it leads to arrives. */
  resetWhenDone?: boolean;
  /** The busy state, when something outside the control also reads or sets it. */
  state?: { pending: boolean; setPending: (pending: boolean) => void };
  /** The sentence when the request got no usable answer; absent, `GENERIC_FAILURE`. A message the server sends still wins. */
  fallback?: string;
}

export interface GuardedAction {
  run: () => Promise<void>;
  pending: boolean;
  /** True from a failure until the next run starts. */
  failed: boolean;
  anchorRef: RefCallback<HTMLElement>;
  announce: (text: string) => void;
  feedback: ReactNode;
}

/** Lends the region a place to stand; the returned function takes it back. */
export type ClaimSlot = (slot: HTMLElement) => () => void;
