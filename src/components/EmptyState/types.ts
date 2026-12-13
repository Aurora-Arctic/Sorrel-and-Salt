import type { ReactNode } from 'react';

export type EmptyStateProps = {
  /** The region's name, "No Spells" or "No Matches". A compact state inside a table has none of its own. */
  label?: string;
  size?: 'page' | 'compact';
  /** The sentence. */
  children: ReactNode;
  /** A second paragraph under the sentence: who can fill the list, or what to try. */
  detail?: ReactNode;
  /** The one thing to do next: a button or a link. */
  action?: ReactNode;
  /** Draws a plain block with no status role, for a page that already announces its own count. */
  quiet?: boolean;
};
