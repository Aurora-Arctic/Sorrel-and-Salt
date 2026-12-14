import type { SignInWays } from '../ConfirmIdentity/types';

export interface PasswordSectionProps {
  /**
   * Whether the account holds a password: it changes one, asked for the current one, or, signed in with
   * a provider alone, sets a first one without it.
   */
  hasPassword: boolean;
  /** Whether the session is younger than Better Auth's `freshAge`; a stale one is asked to confirm it's the member before a first password is set. */
  fresh?: boolean;
  /** The account's own ways in, which the check offers. */
  ways?: SignInWays;
}

export interface TwoFactorSettingsProps {
  enabled: boolean;
  /** Whether the session is younger than Better Auth's `freshAge`. */
  fresh?: boolean;
  /** The account's own ways in, which the Confirm It's You check offers. */
  ways?: SignInWays;
}

export interface Refusal {
  alert?: string;
  current?: string;
  chosen?: string;
}
