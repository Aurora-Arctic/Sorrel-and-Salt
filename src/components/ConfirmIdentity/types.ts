import type { ProviderId } from '../../lib/types';

/** The ways into this account the check may offer, and no others. */
export interface SignInWays {
  /** How many passkeys the account holds; none offers no passkey. */
  passkeys: number;
  /** Whether the account holds a password. */
  password: boolean;
  /** The providers linked to the account, not every provider the site offers. */
  providers: readonly ProviderId[];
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
