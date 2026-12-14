import type { SignInWays } from '../ConfirmIdentity/types';

export interface PasswordSectionProps {
  /**
   * Whether the account holds a password: it changes one, asked for the current one, or, signed in with
   * a provider alone, sets a first one without it.
   */
  hasPassword: boolean;
  /** The account's own ways in, which the check offers. */
  ways?: SignInWays;
}

export interface TwoFactorSettingsProps {
  enabled: boolean;
}

export interface Refusal {
  alert?: string;
  current?: string;
  chosen?: string;
}
