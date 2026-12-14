import type { AccountPasskey } from '../../lib/types';
import type { SignInWays } from '../ConfirmIdentity/types';

export interface PasskeysProps {
  passkeys: readonly AccountPasskey[];
  /** Whether the session is younger than Better Auth's `freshAge`. */
  fresh?: boolean;
  /** The account's own ways in, which the Confirm It's You check offers. */
  ways?: SignInWays;
}

export interface PasskeyRowProps {
  passkey: AccountPasskey;
  onRename: (name: string) => Promise<string | undefined>;
  onRemove: () => Promise<void>;
}

export interface RenameFieldsProps {
  name: string;
  onRename: (name: string) => Promise<string | undefined>;
  close: () => void;
}
