import type { ClearSignInRowsOptions, SignInRows } from './types.ts';

export const SIGN_IN_ROWS: SignInRows = { emptied: [], nulled: [], reset: [], kept: [] };

export class CleanRefused extends Error {
  override name = 'CleanRefused';
}

export function assertNotProduction(_target: string, _production: string | undefined): void {
  throw new Error('Not implemented');
}

export async function clearSignInRows(_options: ClearSignInRowsOptions): Promise<void> {
  throw new Error('Not implemented');
}

export async function clearFromEnvironment(
  _env: Readonly<Record<string, string | undefined>>,
): Promise<void> {
  throw new Error('Not implemented');
}
