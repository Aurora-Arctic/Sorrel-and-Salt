import type { TransitionEvent, CSSProperties } from 'react';

export type SlideState = 'closed' | 'opening' | 'open' | 'closing';

export interface Slide {
  state: SlideState;
  shown: boolean;
  open: () => void;
  /** `snap`: no slide, for a modal sheet that has none. */
  close: (snap?: boolean) => void;
  onTransitionEnd: (event: TransitionEvent<HTMLElement>) => void;
  className: string;
  style: CSSProperties;
}
