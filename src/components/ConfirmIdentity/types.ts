import type { ReactElement } from 'react';
import type { ProviderId } from '../../lib/types';

/** The ways into this account the check may offer, and no others. */
export interface SignInWays {
  /** How many passkeys the account holds; none offers no passkey. */
  passkeys: number;
  /** Whether the account holds a password. */
  password: boolean;
  /** The providers linked to the account, not every provider the site offers. */
  providers: readonly ProviderId[];
  /** Whether the account has two-factor on; absent means off, as the page never leaves it out. */
  twoFactor?: boolean;
}

export interface ConfirmIdentityProps {
  ways: SignInWays;
  /** Called once the check is passed in the page, by a passkey or a password; the section then carries on with its action. */
  onConfirmed: () => void;
  /** Called when the member closes the check without passing it. */
  onClose: () => void;
  /** Where a provider sends the member back to; the account page's Sign-In tab unless given. */
  returnTo?: string;
}

export interface SecurityCheck {
  /** The dialog while the check is open, else nothing; render it once. */
  check: ReactElement | null;
  /** Runs `action` now on a fresh session, else opens the check and runs it once passed. Closing the check runs nothing. */
  before: (action: () => void) => void;
  /** For a refusal's code: when it is `SESSION_NOT_FRESH`, opens the check, runs `action` once passed, and answers true. */
  retryIfStale: (code: unknown, action: () => void) => boolean;
}
