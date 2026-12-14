## Two-factor

Someone who signs in with a password can add a second step: a six-digit code
from an authenticator app, or one of ten backup codes. It is offered, never
required (DESIGN.md §8, "Passwords").

### The config

`twoFactor({ issuer: SITE_NAME })` from `better-auth/plugins/two-factor` is
registered in `src/lib/auth.ts`, with its table `two_factors` and the column
`users.two_factor_enabled` (M16.9, ["Tables"](tables.md)). Everything else is
the plugin's default:

- **TOTP** (time-based one-time password): six digits, a 30-second step, and
  the step either side of the current one accepted, for a clock that drifts.
- **`skipVerificationOnEnable` stays false.** `/two-factor/enable` takes the
  password and returns the app's `otpauth://` link and ten backup codes, but
  the account is not on until `/two-factor/verify-totp` takes a right code
  from the app. A person who never finishes the setup is left with two-factor
  off.
- **No emailed code.** The `otpOptions` method is not configured, so the
  second step is the app's code or a backup code.
- **"Trust this device"** is the plugin's own signed cookie, lasting 30 days.
  A sign-in from that browser skips the second step; any other browser is
  asked.

The client half is `twoFactorClient()` in `src/lib/auth-client.ts`, with no
options, so it does no redirect of its own: the password form reads
`twoFactorRedirect` from the sign-in answer and shows the second step
([`components/sign-in-panel.md`](../components/sign-in-panel.md),
"Two-factor"). Turning it on and off is in the account page's own Two-Factor Sign-In section
([`components/password-section.md`](../components/password-section.md),
"Two-factor").

### The password the settings take

Turning on, turning off, showing the app's link again
(`/two-factor/get-totp-uri`) and making new backup codes each take the
account's password. A wrong one there counts toward the password lockout as a
failed sign-in does, and while the lock is on the right one is refused too, with
the code `PASSWORD_SIGN_IN_PAUSED` rather than a wrong password's
([`passwords.md`](passwords.md), "Lockout"). Turning off also needs a fresh
session, one under a day old: the plugin checks only that a session exists, so
the hook on `/two-factor/disable` in `src/lib/auth.ts` refuses an older one
with Better Auth's `SESSION_NOT_FRESH`, and the account page opens the
Confirm It's You check, then turns it off
([`components/confirm-identity.md`](../components/confirm-identity.md)).

### Which sign-ins are asked

Only `/sign-in/email`, the password sign-in. The plugin's hook answers that
path alone, so a provider or passkey sign-in makes its session with no second
step (`tests/db/passkey-sign-in.test.ts`): a provider holds its own second
factor, and a passkey is one already. The section is shown only to an account
that holds a password, and the plugin refuses `/two-factor/enable` from an
account without one, so no account with two-factor on is ever without a
password.

### Staff need a second step

A Keeper or Curator uses the staff areas only while the account holds two-factor or a passkey. The check runs each time the session is read, not when the role is granted. A Keeper may still make an account with neither a Keeper or a Curator; that account is held back until it adds one.

- **One file builds every session.** `src/lib/session-builder.ts` turns Better Auth's user row into the service-level `Session`, for the session reader (`src/lib/request-session.ts`) and for the four places `src/lib/auth.ts` acts for an account. Its `userSession` builds the fixed signed-out sender's session. `tests/guards/session-construction.test.ts` fails a `Session` built anywhere else.
- **A held-back account acts as a user.** A staff account with `two_factor_enabled` false and no passkey gets `role: 'user'`, and `awaitingSecondFactor` names the role it holds. So every reader of `session.role` sees no staff power without being changed. The passkey lookup (`accountHoldsPasskey` in the identity module) runs only for a staff account with two-factor off.
- **The checks say why they refuse.** `assertCurator` throws `SecondFactorRequired`, a kind of `Forbidden`, for either held role. `assertSiteAdmin` throws it for a held-back Keeper, and a plain `Forbidden` for a held-back Curator, since a second step would not make a Curator a Keeper. GraphQL answers `SecondFactorRequired` with the code `SECOND_FACTOR_REQUIRED`; a field refused by its `admin` or `curator` scope still answers `FORBIDDEN`.
- **The staff pages send the account to a page that says what to add.** `requireAdminSession` and `requireCuratorSession` redirect on `SecondFactorRequired` to `/account/second-factor-required`. That page links to the two-factor and passkey sections of `/account/sign-in`. An account with no password is offered a passkey or setting a password instead, since two-factor needs a password. An account that is not held back is sent from the page to `/`.
- **The links stay.** The viewer's `canCurate`, the help pages' staff link and the landing after sign-in read the held role. So the top bar still shows the Curator and Keepers links, and following one leads to the refusal, except the Staff Help link, which opens Staff Help.
- **A held-back account reads Staff Help and writes nothing.** `assertStaffHelpReader` (identity module) passes by the role the account holds, and `reachOf`, `readStaffHelpArticle`, `listStaffHelpArticles` and `requireStaffHelpSession` use it, so a held-back Keeper reads the `staff` and `keeper` rows, a held-back Curator the `staff` rows, and search follows. `assertCurator`, `assertSiteAdmin`, every help write and the keeper help editor still refuse it. The `/help/staff` layout leaves out the support count, which the support read refuses. Tests: `tests/modules/help/services/help-reads.test.ts`, `tests/lib/request-session.test.ts`.
- **A held-back Keeper is not promoted again.** The primary-admin promotion counts `awaitingSecondFactor === 'admin'` as already a Keeper.
- **A held-back Keeper cannot impersonate.** Better Auth's impersonate endpoint reads the role stored on the row, so the `before` hook in `src/lib/auth.ts` builds the caller's session and answers 403 when `awaitingSecondFactor` is set. Test: `tests/db/impersonation.test.ts`.
- **Fixtures hold two-factor.** Fixtures E and F and the e2e `signInAs` staff accounts have it on, so tests that do not test the gate reach the staff areas. Tests: `tests/lib/request-session.test.ts`, `tests/modules/identity/services/site-admin.test.ts`, `tests/db/staff-second-factor.test.ts` and `tests/e2e/staff-second-factor.spec.ts`.

### Wrong codes

Wrong codes are held by the plugin's own lockout, not by the password count
of M16.5 (DESIGN.md §8):

- one sign-in's challenge takes 5 codes, then the person starts again from
  the password;
- 10 wrong codes on an account lock its second step for 15 minutes
  (`ACCOUNT_TEMPORARILY_LOCKED`, 429), and a right code is refused meanwhile;
- they leave `sign_in_failures` alone, so a wrong code never locks the
  password and a wrong password never locks the codes.

The plugin's own rate rule, 3 requests per 10 seconds per address on every
`/two-factor/*` path, applies in every deploy ([`rate-limiting.md`](rate-limiting.md)).

### What is encrypted, and under which key

The plugin stores the app's secret and the backup codes encrypted with the
auth secret. The app sets Better Auth's versioned `secrets` option
(`src/lib/auth-secrets.ts`), so every encrypted value starts `$ba$<version>$`
and names the key it was written under. A new key can then be added without
making any enrolment unreadable: how is in [`config.md`](config.md), "Rotating
the secret". The versions were in place before the first enrolment could
exist, so no two-factor row was ever written unversioned.

### Tests

`tests/db/two-factor.test.ts` drives Better Auth's own endpoints against the
database: turning on needs the password and a code, turning off the password
and a fresh session; a wrong password at each settings endpoint is counted and
held as a sign-in's is;
the right password alone does not sign in, the right code does and a wrong one
does not; a backup code works once; a trusted device skips the step and
another does not; the code lockout leaves the password count alone; and an
enrolment made under the old key still verifies after a new key is added, and
fails once the old one is removed. The codes come from
`tests/support/two-factor.ts`, which computes them from the `otpauth://` link
as an app does. Story 75's browser flow is
`tests/e2e/stories/75-two-factor.spec.ts`: it turns two-factor on from the
account page with a code computed from the key the page shows, then signs in
with the password and a fresh code.
