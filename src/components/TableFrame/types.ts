import type { ReactNode } from 'react';

export type TableFrameProps = {
  /** The name the scrolling region is announced by. */
  label: string;
  /** True while the table is a placeholder: the frame then takes no region role and no Tab stop. */
  pending?: boolean;
  children: ReactNode;
};
