import type { SeedCompendiumFile } from '../types';
import type { UncategorisedFile } from './types';

/** Each entry file that names no category on the entry or on any form, in the order given. */
export function uncategorisedFiles(_files: readonly SeedCompendiumFile[]): UncategorisedFile[] {
  throw new Error('Not implemented');
}
