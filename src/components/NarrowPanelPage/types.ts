import type { ReactNode } from 'react';

export interface NarrowPanelPageProps {
  /** The page's `main` landmark (the default), or a `div` where a layout already holds the landmark. */
  as?: 'main' | 'div';
  /** The band drawn above the frame, such as the coven switcher's row. */
  contextRow?: ReactNode;
  title: ReactNode;
  lede?: ReactNode;
  /** A class added to the frame round the panel, such as `page-frame--in-column` inside a layout's column. */
  frameClassName?: string;
  /** A class added to the panel after its own. */
  className?: string;
  /** A link above the heading, such as a "Back to …" link, drawn at the card’s start. */
  back?: ReactNode;
  /** `start` sets the whole card against the start edge, not centred as its sibling pages are. */
  align?: 'start';
  children: ReactNode;
}
