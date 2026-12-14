'use client';

import { type FormEvent, type ReactElement, useState } from 'react';
import { signIn, useSession } from '../../lib/auth-client';
import { settled } from '../../lib/auth-call';
import { TOO_MANY_ATTEMPTS, WRONG_CREDENTIALS, rateLimited } from '../../lib/auth-messages';
import { rememberCheckedAccount } from '../../lib/checked-account';
import { reportLeaving } from '../../lib/navigation';
import { ACCOUNT_SIGN_IN_PATH } from '../../lib/sign-in';
import { SOCIAL_PROVIDERS } from '../../lib/social-providers';
import type { ProviderId } from '../../lib/types';
import { useResultFocus } from '../../lib/use-result-focus';
import BusyButton from '../BusyButton';
import { useGuardedAction } from '../ClickFeedback/use-guarded-action';
import Modal from '../Modal';
import Notice from '../Notice';
import PasswordField from '../PasswordField';
import ProviderButton from '../SignInPanel/provider-button';
import TwoFactorStep from '../SignInPanel/two-factor-step';
import type { ConfirmIdentityProps } from './types';

// The Confirm It's You check, a re-check of the signed-in account and not a sign-in (claude-docs/components/confirm-identity.md).

export const PASSKEY_CHECK_ERROR =
  'That passkey did not confirm it is you. Try again, or use another way.';
export const CHECK_FAILED = 'We could not confirm it is you. Try again.';
// With two-factor on, the passkey and providers come before the password, and a password sign-in ends the session before it asks for the code, so closing at that step signs the member out.
export const CODE_STEP_WARNING =
  'Because two-factor is on, closing this check at the code step signs you out.';
const PASSKEY_NAME = 'Use a Passkey';

const PasskeyWay = ({ onConfirmed }: { onConfirmed: () => void }): ReactElement => {
  const { anchorRef, run, pending, feedback } = useGuardedAction({
    name: PASSKEY_NAME,
    resetWhenDone: false,
    action: async () => {
      // A dropped connection throws rather than answering `error`; both say so.
      const result = await settled(signIn.passkey());
      if (result?.error) return PASSKEY_CHECK_ERROR;
      onConfirmed();
    },
  });
  return (
    <div className="sign-in-panel__provider">
      <BusyButton
        ref={anchorRef}
        busy={pending}
        busyLabel="Checking"
        className="btn sign-in-panel__button sign-in-panel__button--passkey"
        aria-disabled={pending || undefined}
        onClick={() => void run()}
      >
        {PASSKEY_NAME}
      </BusyButton>
      {feedback}
    </div>
  );
};

const PasswordWay = ({
  onConfirmed,
  onCode,
  notice,
  warning,
}: {
  onConfirmed: () => void;
  onCode: () => void;
  notice?: string;
  warning?: string;
}): ReactElement => {
  const email = useSession().data?.user.email;
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<{ field?: string; alert?: string }>({});
  const { ref, settle } = useResultFocus<HTMLDivElement>();
  const ready = password !== '' && Boolean(email) && !pending;

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    // A disabled submit stops a click, not Enter in a field.
    if (!ready || !email) return;
    setPending(true);
    setProblem({});
    const { data, error } = await settled(signIn.email({ email, password }));
    setPending(false);
    if (error) {
      setProblem(
        rateLimited(error)
          ? { alert: TOO_MANY_ATTEMPTS }
          : error.status === 401
            ? { field: WRONG_CREDENTIALS }
            : { alert: CHECK_FAILED },
      );
      settle();
      return;
    }
    setPassword('');
    if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) {
      onCode();
      return;
    }
    onConfirmed();
  };

  const alert = problem.alert ?? notice;
  return (
    <div ref={ref}>
      {alert && (
        <Notice kind="error" result>
          {alert}
        </Notice>
      )}
      {/* `noValidate`: every refusal is the server's, worded and placed like the rest. */}
      <form className="form" onSubmit={(event) => void submit(event)} noValidate>
        <PasswordField
          label="Password"
          purpose="current"
          value={password}
          onChange={(value) => {
            setPassword(value);
            setProblem((was) => (was.field ? { ...was, field: undefined } : was));
          }}
          error={problem.field}
          note={warning}
          required
        />
        <div className="form__actions">
          <BusyButton
            type="submit"
            className="btn btn--solid"
            disabled={!ready}
            busy={pending}
            busyLabel="Checking"
          >
            Confirm
          </BusyButton>
        </div>
      </form>
    </div>
  );
};

const ConfirmIdentity = ({
  ways,
  onConfirmed,
  onClose,
  returnTo,
}: ConfirmIdentityProps): ReactElement => {
  const [asking, setAsking] = useState(false);
  const [restarted, setRestarted] = useState<string>();
  const [signingIn, setSigningIn] = useState<ProviderId | null>(null);
  const userId = useSession().data?.user.id;
  const linked = SOCIAL_PROVIDERS.filter((provider) => ways.providers.includes(provider.id));

  const viaProvider = async (providerId: ProviderId): Promise<string | undefined> => {
    setSigningIn(providerId);
    if (userId) rememberCheckedAccount(userId);
    // A dropped connection throws rather than answering `error`; both say so.
    const { error } = await settled(
      signIn.social({ provider: providerId, callbackURL: returnTo ?? ACCOUNT_SIGN_IN_PATH }),
    );
    if (error) {
      setSigningIn(null);
      return CHECK_FAILED;
    }
    // The redirect has started: keep the page bar up until the browser leaves.
    reportLeaving();
    return undefined;
  };

  const passwordWay = ways.password && (
    <PasswordWay
      onConfirmed={onConfirmed}
      onCode={() => setAsking(true)}
      notice={restarted}
      warning={ways.twoFactor ? CODE_STEP_WARNING : undefined}
    />
  );
  const providerWays = linked.length > 0 && (
    <div className="confirm-identity__providers">
      {linked.map((provider) => (
        <ProviderButton
          key={provider.id}
          provider={provider}
          available
          lastUsed={false}
          signingIn={signingIn}
          onSignIn={viaProvider}
        />
      ))}
    </div>
  );

  return (
    <Modal title="Confirm It's You" onClose={onClose}>
      {asking ? (
        <TwoFactorStep
          onVerified={onConfirmed}
          onRestart={(reason) => {
            setAsking(false);
            setRestarted(reason);
          }}
        />
      ) : (
        <div className="confirm-identity">
          <p>
            This is a security check. Confirm it is you with one of the ways you sign in to this
            account.
          </p>
          {ways.passkeys > 0 && <PasskeyWay onConfirmed={onConfirmed} />}
          {ways.twoFactor ? (
            <>
              {providerWays}
              {passwordWay}
            </>
          ) : (
            <>
              {passwordWay}
              {providerWays}
            </>
          )}
        </div>
      )}
    </Modal>
  );
};

export default ConfirmIdentity;
