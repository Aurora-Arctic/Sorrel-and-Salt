import type { SpellRecipeBodyProps } from '../SpellRecipe/types';

export type SpellPreviewProps = SpellRecipeBodyProps & {
  title: string;
  demoNotice?: string;
};

export type Ember = {
  kind: 'hot' | 'ash';
  shape: 0 | 1 | 2 | 3;
  x?: number;
  right?: number;
  bottom?: number;
  w: number;
  h: number;
  d: number;
  delay: number;
  sway: number;
};

export type Fleck = {
  right: number;
  bottom: number;
  w: number;
  h: number;
  peak: number;
  d: number;
  delay: number;
};

export type Heat = {
  right: number;
  bottom: number;
  delay: number;
};

// 'idle': not asked for; 'held': the screen is kept on; 'dropped': the browser took it back (tab hidden) and it is
// asked for again on return; 'off': turned off by the person; 'asking': turned on again, unanswered; 'failed':
// refused, nothing to show.
export type WakeLockStatus = 'idle' | 'held' | 'dropped' | 'off' | 'asking' | 'failed';

export type WakeLock = {
  shown: boolean;
  held: boolean;
  toggle: () => void;
};
