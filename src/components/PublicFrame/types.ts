import type { ReactNode } from 'react';
import type { SiteLink } from '../AppShell/types';
import type { ProviderId } from '../../lib/types';

export interface PublicFrameProps {
  /** The providers the server holds credentials for, from `configuredProviders()`, for the sign-in dialog. */
  configured: readonly ProviderId[];
  children: ReactNode;
}

export interface PublicEndProps {
  configured: readonly ProviderId[];
  /** The bar's site links, which the menu lists once the bar has no room for them. */
  links: readonly SiteLink[];
}

export type PublicEndNatural = {
  // The width each step needs: everything in the bar, the links in the menu, then Sign In in it too.
  widths: number[];
  // The disc's own width, kept to tell a change of text size from a change of the window.
  disc: number;
};

export type SiteMenuProps = Pick<PublicEndProps, 'links'> & { withSignIn: boolean };
