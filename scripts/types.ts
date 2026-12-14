// Import this file with `import type` and the `.ts` extension: Node's type stripping keeps any other import,
// which fails at link time.

export interface Finding {
  file: string;
  rule: string;
  statement: string;
}

export interface JournalEntry {
  idx: number;
  tag: string;
  when: number;
}

export type Classification = 'missing' | 'empty' | 'placeholder' | 'present';

export type Verdict = { ok: true } | { ok: false; code: string; message: string };

export interface Failure {
  key: string;
  code: string;
  message: string;
}

export interface AssertionResult {
  ok: boolean;
  report: string[];
  failures: Failure[];
}

export interface ProbeResult {
  ok: boolean;
  identity?: { database: string; user: string; version: string };
  /** Already scrubbed of secrets, so safe to print. */
  description?: string;
}

export interface SetupResult {
  from: string;
  to: string;
  outcome: 'copied' | 'kept';
}

/** A column the clear-sign-in-rows clean names. */
export interface SignInColumn {
  table: string;
  column: string;
}

/** What the clean does to a database copy: tables emptied, columns nulled, flags reset, columns replaced, and columns kept with the reason. */
export interface SignInRows {
  emptied: readonly string[];
  nulled: readonly SignInColumn[];
  reset: readonly (SignInColumn & { value: boolean })[];
  replaced: readonly SignInColumn[];
  kept: readonly (SignInColumn & { reason: string })[];
}

/** The test Keeper the clean adds, from GitHub secrets. */
export interface TestKeeper {
  email: string;
  password: string;
  /** The authenticator key as an app takes it: base32, no padding. */
  totpSecret: string;
}

export interface ClearSignInRowsOptions {
  databaseUrl: string;
  productionUrl: string | undefined;
  /** The copy's sign-in secret, which encrypts the Keeper's authenticator key as the app reads it. */
  signInSecret: string;
  keeper: TestKeeper;
}

export interface FindTestKeeperOptions {
  databaseUrl: string;
  productionUrl: string | undefined;
  email: string;
}
