import type { SeedCompendiumFile } from '../types';
import { namesCategory } from './rows';
import type { UncategorisedFile } from './types';

/** Each entry file that names no category on the entry or on any form, in the order given. */
export function uncategorisedFiles(files: readonly SeedCompendiumFile[]): UncategorisedFile[] {
  return files
    .filter(({ entry }) => !namesCategory(entry))
    .map(({ path, status }) => ({ path, status }));
}
