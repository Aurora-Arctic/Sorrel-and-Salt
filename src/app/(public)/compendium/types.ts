import type { CompendiumSearchParams } from '../../(shell)/curator/compendium/types';

export interface PublicCompendiumPageProps {
  searchParams: Promise<PublicCompendiumSearchParams>;
}

export type PublicCompendiumSearchParams = CompendiumSearchParams;

export interface CardCoven {
  workspaceId: string;
  covenSlug: string;
  name: string;
  canAnnotate: boolean;
  canMakeOurs: boolean;
  canRemove: boolean;
  canStock: boolean;
}

export interface WritableCoven {
  id: string;
  slug: string;
  name: string;
}
