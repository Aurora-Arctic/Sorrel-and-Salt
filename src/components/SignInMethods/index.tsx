'use client';

import { type ReactElement, useState } from 'react';
import { linkSocial, unlinkAccount } from '../../lib/auth-client';
import {
  ACCOUNT_PASSKEYS_PATH,
  ACCOUNT_PASSWORD_PATH,
  ACCOUNT_SIGN_IN_PATH,
  GENERIC_LINK_ERROR,
  UNLINK_NOT_DONE,
  unlinkErrorMessage,
} from '../../lib/sign-in';
import { reportLeaving } from '../../lib/navigation';
import { SOCIAL_PROVIDERS } from '../../lib/social-providers';
import type { LinkedAccount, ProviderId } from '../../lib/types';
import { useAnnounce } from '../ClickFeedback/status-region';
import { useSecurityCheck } from '../ConfirmIdentity/use-security-check';
import Notice from '../Notice';
import { useRestoredFromCache } from '../../lib/use-restored-from-cache';
import { ProviderRow } from './provider-row';
import { SectionRow } from './section-row';
import type { ProviderRemoval, SignInMethodError, SignInMethodsProps } from './types';
import { plural } from '@/lib/text';

// The account page's list of the ways into this account. A removal on a session too old for it opens the Confirm It's You
// check first. The heading and intro are the page's (claude-docs/components/sign-in-methods.md).

const SignInMethods = ({
  passwordHeld,
  passkeyCount,
  linked,
  configured,
  error,
  fresh = true,
  ways,
}: SignInMethodsProps): ReactElement => {
  // Seeded from the server's list; a removal answers in place rather than
  // reloading the page.
  const [accounts, setAccounts] = useState(linked);
  // The server-rendered callback error, which no press here raised, so a `Notice` rather than a click's callout; any
  // press here clears it (claude-docs/components/click-feedback.md).
  const [alert, setAlert] = useState<SignInMethodError | undefined>(error);
  const [pending, setPending] = useState<string>();
  const announce = useAnnounce();
  const securityCheck = useSecurityCheck({ fresh, ways });
  // The provider whose link hop is under way: the browser is leaving for it.
  const [linking, setLinking] = useState<ProviderId>();
  // The page is left for the provider's own, so on success `linking` stays set
  // until the browser goes; a return from the back-forward cache (the page
  // restored as it was left) clears it, as on /sign-in.
  useRestoredFromCache(() => setLinking(undefined));

  const handleAdd = async (providerId: ProviderId): Promise<string | undefined> => {
    if (!configured.includes(providerId)) return undefined;
    setAlert(undefined);
    setLinking(providerId);
    // A dropped connection throws rather than answering `error`; both say so.
    const result = await (async () => {
      try {
        return await linkSocial({
          provider: providerId,
          callbackURL: ACCOUNT_SIGN_IN_PATH,
          // The provider rides back on the failure, so the page can put the
          // sentence in this row (claude-docs/components/sign-in-methods.md).
          errorCallbackURL: `${ACCOUNT_SIGN_IN_PATH}?provider=${providerId}`,
        });
      } catch (thrown) {
        return { error: thrown };
      }
    })();
    if (result?.error) {
      setLinking(undefined);
      return GENERIC_LINK_ERROR;
    }
    // The redirect has started: keep the page bar up until the browser leaves.
    reportLeaving();
    return undefined;
  };

  // After the check, the row's own callout is gone, so a failure shows as the row's error instead.
  const removeAfterCheck = (account: LinkedAccount, label: string): void => {
    void handleRemove(account, label, true).then((message) => {
      if (message) setAlert({ providerId: account.providerId, message });
    });
  };

  const handleRemove = async (
    account: LinkedAccount,
    label: string,
    checked = false,
  ): Promise<string | undefined> => {
    setAlert(undefined);
    if (!fresh && ways && !checked) {
      securityCheck.before(() => removeAfterCheck(account, label));
      return undefined;
    }
    setPending(account.id);
    // A refusal answers `error` with a code; a dropped connection throws, and takes the generic
    // sentence.
    // A thrown call never answered, which says what was not done; an answer without a code is a refusal.
    const result = await unlinkAccount({ accountId: account.id }).catch(() => undefined);
    setPending(undefined);
    // The row survives a refusal, so the sentence goes under its Remove.
    if (result === undefined) return UNLINK_NOT_DONE;
    if (result?.error) {
      const { code } = result.error;
      if (securityCheck.retryIfStale(code, () => removeAfterCheck(account, label)))
        return undefined;
      return unlinkErrorMessage(code);
    }
    setAccounts((current) => current.filter((candidate) => candidate.id !== account.id));
    announce(`${label} was removed from your sign-in methods.`);
    return undefined;
  };

  const removal: ProviderRemoval = accounts.length < 2 ? 'last' : 'offered';
  const listAlert = alert && alert.providerId === undefined ? alert.message : undefined;

  return (
    <div className="sign-in-methods">
      {securityCheck.check}
      {listAlert && <Notice kind="error">{listAlert}</Notice>}
      <ul className="sign-in-methods__list">
        {SOCIAL_PROVIDERS.map((provider) => {
          const account = accounts.find((candidate) => candidate.providerId === provider.id);
          // A hidden provider is not offered, but a link already made is still listed so it can be removed.
          if (provider.hidden && !account) return null;
          return (
            <ProviderRow
              key={provider.id}
              provider={provider}
              state={
                account ? 'linked' : configured.includes(provider.id) ? 'addable' : 'unavailable'
              }
              removal={removal}
              pending={pending !== undefined}
              busy={account ? pending === account.id : linking === provider.id}
              error={alert?.providerId === provider.id ? alert.message : undefined}
              onAdd={() => handleAdd(provider.id)}
              onRemove={async () => (account ? handleRemove(account, provider.label) : undefined)}
            />
          );
        })}
        <SectionRow
          label="Password"
          status={passwordHeld ? 'Set' : 'Not Set'}
          href={ACCOUNT_PASSWORD_PATH}
          linkLabel={passwordHeld ? 'Manage Password' : 'Set Password'}
        />
        <SectionRow
          label="Passkeys"
          status={
            passkeyCount === 0
              ? 'None Added'
              : `${passkeyCount} ${plural(passkeyCount, 'passkey', 'passkeys')}`
          }
          href={ACCOUNT_PASSKEYS_PATH}
          linkLabel="Manage Passkeys"
        />
      </ul>
    </div>
  );
};

export default SignInMethods;
