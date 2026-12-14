# ConfirmIdentity

`src/components/ConfirmIdentity/` is the Confirm It's You check: a dialog (on `Modal`) that asks a signed-in member to pass one of the account's own ways in again, on the page, before an action that needs a fresh session. It is a security check, not a sign-in: it never asks which account.

## Contracts

- **Props** (`types.ts`): `ways` (what the account holds: `passkeys` count, `password` flag, linked `providers`), `onConfirmed`, `onClose`, and `returnTo`. The owner mounts it and unmounts it in both callbacks.
- **Only the account's own ways are offered.** "Use a Passkey" when `ways.passkeys > 0`; a Password field and Confirm when `ways.password`; "Continue with X" for each linked provider, never one the site offers but the account has not linked. The order is passkey, password, then providers.
- **With two-factor on** (`ways.twoFactor`, optional and off when absent, set by the Sign-In page from `twoFactorEnabled`), the order is passkey, providers, then password, and a sentence before the password field says closing the check at the code step signs the member out. It is the field's `note`, so the field names it in `aria-describedby`. Better Auth's password sign-in ends the session before it asks for the code; a passkey or a provider never asks for one.
- **A passkey or password passes in place.** The passkey calls `signIn.passkey()`; the password calls `signIn.email` with the address from `useSession`. Either makes a fresh session beside the old one and calls `onConfirmed`. A wrong password is said under the field with focus on it; a failed passkey is said under its button. The dialog stays open on any refusal.
- **Two-factor** shows `TwoFactorStep` inside the dialog with `onVerified={onConfirmed}` ([`sign-in-panel.md`](sign-in-panel.md)).
- **A provider leaves the page** and returns to `returnTo`, the account's Sign-In tab by default, so `onConfirmed` is not called: the action waits for the member on the fresh session.
- **Same account on return.** Before leaving for a provider, the check stores the signed-in user's id in `sessionStorage`; the Sign-In tab compares it with the session after the return, clears it, and names a mismatch (see `ReturnedAccountNotice`). The notice reads storage once per mount, as an external store, and keeps what it read: the server render has no `sessionStorage`, and the read clears the key. No password is ever stored.
- **Reuse.** Any section that needs a fresh session mounts it. Set Password, Turn Off Two-Factor, Add a Passkey and Remove on Sign-In Methods do, each through the `useSecurityCheck` hook (`use-security-check.tsx`): `before(action)` opens the check on a stale session and runs `action` once it is passed, and `retryIfStale(code, action)` does the same for a `SESSION_NOT_FRESH` refusal. Closing the check unpassed changes nothing ([`password-section.md`](password-section.md), [`passkeys.md`](passkeys.md), [`sign-in-methods.md`](sign-in-methods.md)).

Stories: `src/components/ConfirmIdentity/index.stories.tsx`. Tests: `tests/components/ConfirmIdentity/`, `tests/e2e/confirm-identity.spec.ts`.
