import type { RenderableEntryFile } from '../../../support/seed/types';

export interface FixtureFolder {
  root: string;
  write: (path: string, text: string) => void;
  writeEntry: (file: RenderableEntryFile, at?: string) => void;
  remove: () => void;
}
