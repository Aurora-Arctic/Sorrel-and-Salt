import type { ReactNode, Ref } from 'react';
import type { Route } from 'next';
import type { ShellViewer, ShellWorkspace } from '../../lib/types';

export interface AppShellProps {
  viewer: ShellViewer;
  workspaces: readonly ShellWorkspace[];
  children: ReactNode;
}

export interface SiteLink {
  label: string;
  href: Route;
  base: string;
  /** Further paths that mark this link current: a page served elsewhere that belongs to the link's area. */
  alsoAt?: readonly string[];
  /** Offered to every viewer, an unverified account included; any other link is a verified account's alone. */
  open?: boolean;
}

export interface SiteNavProps {
  links: readonly SiteLink[];
}

/** How the bar has room to show Add Ingredient: its label, a plus, or nothing, folded into the account panel. */
export type AddIngredientForm = 'label' | 'plus' | 'folded';

/** What the account panel's folded item calls: the button's main action. */
export interface AddIngredientHandle {
  add: () => void;
}

export interface AddIngredientButtonProps {
  viewer: ShellViewer;
  workspaces: readonly ShellWorkspace[];
  form?: AddIngredientForm;
  handle?: Ref<AddIngredientHandle>;
}

export interface ShellEndProps {
  viewer: ShellViewer;
  workspaces: readonly ShellWorkspace[];
  links: readonly SiteLink[];
}

export type AddDestination =
  | { kind: 'compendium'; key: string; name: string }
  | { kind: 'coven'; key: string; name: string; workspace: ShellWorkspace };

export interface PausedNoticeProps {
  until: Date | null;
  className: string;
}

export type ShellEndNatural = {
  // The width each step's block needs.
  widths: number[];
  // The disc's own width, kept to tell a change of text size from a change of the window.
  disc: number;
  // Add Ingredient was in the block when measured: it can arrive after, once its boundary resolves.
  group: boolean;
};
