'use client';

import { useMutation } from '@tanstack/react-query';
import { usePendingNavigation } from '../../lib/navigation';
import { type FormEvent, type ReactElement, useState } from 'react';
import { graphql } from '@/lib/graphql-document';
import { changePassword, requestPasswordReset, useSession } from '../../lib/auth-client';
import { settled } from '../../lib/auth-call';
import type { AuthFailure } from '../../lib/types';
import { useResultFocus } from '../../lib/use-result-focus';
import { TOO_MANY_ATTEMPTS, rateLimited } from '../../lib/auth-messages';
import { notDone, readGraphqlFailure, readGraphqlFailureCode } from '../../lib/graphql-failure';
import { isPlaceholderAddress } from '../../lib/email-address';
import { graphqlRequest } from '../../lib/graphql-client';
import { newPasswordRefusal, PASSWORD_CHECK_UNAVAILABLE } from '../../lib/password-refusals';
import BusyButton from '../BusyButton';
import Notice from '../Notice';
import ConfirmIdentity from '../ConfirmIdentity';
import PasswordField from '../PasswordField';
import { GENERIC_RESET_REQUEST_ERROR } from '../ForgotPasswordForm';
import type { PasswordSectionProps } from './types';
import type { Refusal } from './types';

export const PASSWORD_NOT_SET = notDone('The password', 'set');

// The account page's Password section: change through Better Auth's client, or set a first password through
// `setPassword`, as its endpoint for that answers only on the server (claude-docs/components/password-section.md).

export const WRONG_CURRENT_PASSWORD = "That isn't your current password.";
export const GENERIC_CHANGE_ERROR = 'Your password was not changed. Try again.';

const SetPasswordDocument = graphql(`
  mutation SetPassword($newPassword: String!) {
    setPassword(newPassword: $newPassword)
  }
`);

function changeRefusal(failure: AuthFailure): Refusal {
  const chosen = newPasswordRefusal(failure);
  if (chosen) return { chosen };
  if (failure.code === 'INVALID_PASSWORD') return { current: WRONG_CURRENT_PASSWORD };
  if (rateLimited(failure)) return { alert: TOO_MANY_ATTEMPTS };
  // A 500 is the breached-password check unreachable, which refuses rather than waves through.
  return { alert: failure.status === 500 ? PASSWORD_CHECK_UNAVAILABLE : GENERIC_CHANGE_ERROR };
}

const PasswordSection = ({ hasPassword, ways }: PasswordSectionProps): ReactElement => {
  const { refresh } = usePendingNavigation();
  const email = useSession().data?.user.email;
  // Whether the account holds a password: the props' answer until a first one is set here.
  const [held, setHeld] = useState(hasPassword);
  const [current, setCurrent] = useState('');
  const [chosen, setChosen] = useState('');
  const [changing, setChanging] = useState(false);
  const [problem, setProblem] = useState<Refusal>({});
  const [sending, setSending] = useState(false);
  // The first password waits here, in memory only, while the check is open.
  const [checking, setChecking] = useState(false);
  const [saved, setSaved] = useState<'changed' | 'set' | 'link'>();

  const setFirst = useMutation({
    mutationFn: (newPassword: string) => graphqlRequest(SetPasswordDocument, { newPassword }),
    onSuccess: () => {
      setChosen('');
      setHeld(true);
      setSaved('set');
      settle();
      refresh();
    },
    onError: (failure) => {
      // Only the server can tell the sign-in is over a day old; once the check passes, onConfirmed sends the password again.
      if (ways && readGraphqlFailureCode(failure) === 'SESSION_NOT_FRESH') {
        setChecking(true);
        return;
      }
      const { field, alert } = readGraphqlFailure(failure, ['newPassword'], PASSWORD_NOT_SET);
      setProblem({ chosen: field?.message, alert });
      settle();
    },
  });

  const { ref, settle } = useResultFocus<HTMLDivElement>();
  const pending = changing || setFirst.isPending || sending;
  const ready = chosen !== '' && (!held || current !== '') && !pending;

  // The reset link goes to the account's own address and is what proves the owner: this session sets
  // no new password without it.
  const sendResetLink = async (): Promise<void> => {
    if (!email || sending) return;
    setSending(true);
    setProblem({});
    setSaved(undefined);
    const { error } = await settled(requestPasswordReset({ email, redirectTo: '/reset-password' }));
    setSending(false);
    if (error) {
      setProblem({ alert: rateLimited(error) ? TOO_MANY_ATTEMPTS : GENERIC_RESET_REQUEST_ERROR });
    } else {
      setSaved('link');
    }
    settle();
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    // A disabled submit stops a click, not Enter in a field.
    if (!ready) return;
    setProblem({});
    setSaved(undefined);
    if (!held) {
      setFirst.mutate(chosen);
      return;
    }
    setChanging(true);
    // Better Auth answers `{ error }` for a refusal and throws for a dropped connection. The
    // server signs out every other session whatever the request says; asking for it keeps the
    // request honest.
    const { error } = await settled(
      changePassword({
        currentPassword: current,
        newPassword: chosen,
        revokeOtherSessions: true,
      }),
    );
    setChanging(false);
    if (error) {
      setProblem(changeRefusal(error));
      settle();
      return;
    }
    setCurrent('');
    setChosen('');
    setSaved('changed');
    settle();
    refresh();
  };

  return (
    <div className="password-section" ref={ref}>
      {problem.alert && (
        <Notice kind="error" result>
          {problem.alert}
        </Notice>
      )}
      {saved === 'changed' && (
        <Notice kind="success" result>
          Your password was changed, and every other device signed in to your account has been
          signed out.
        </Notice>
      )}
      {saved === 'set' && (
        <Notice kind="success" result>
          Your password is set. You can sign in with your email address and this password as well as
          your providers.
        </Notice>
      )}
      {saved === 'link' && (
        <Notice kind="success" result>
          We've sent a link to your email address to choose a new password. The link works once,
          within 15 minutes.
        </Notice>
      )}
      {/* `noValidate`: every refusal is the server's, worded and placed like the rest. */}
      <form className="form" onSubmit={(event) => void submit(event)} noValidate>
        {/* A password manager saves a password against the username in the same form, so the account's
            address rides along, read-only and visually hidden (not `display: none`, which managers skip). A placeholder address is no username. */}
        {email && !isPlaceholderAddress(email) && (
          <input
            type="email"
            name="username"
            id="password-section-username"
            autoComplete="username"
            value={email}
            readOnly
            tabIndex={-1}
            aria-hidden
            className="password-section__username"
          />
        )}
        {held && (
          <PasswordField
            label="Current Password"
            name="current-password"
            purpose="current"
            value={current}
            onChange={setCurrent}
            error={problem.current}
            required
          />
        )}
        <PasswordField
          label="New Password"
          name="new-password"
          purpose="new"
          value={chosen}
          onChange={setChosen}
          error={problem.chosen}
          required
        />
        <div className="form__actions">
          <BusyButton
            type="submit"
            className="btn btn--solid"
            disabled={!ready}
            busy={pending}
            busyLabel={held ? 'Changing Password' : 'Setting Password'}
          >
            {held ? 'Change Password' : 'Set Password'}
          </BusyButton>
          {held && email && !isPlaceholderAddress(email) && (
            <BusyButton
              type="button"
              className="btn btn--quiet btn--small"
              busy={sending}
              busyLabel="Sending Link"
              disabled={pending}
              onClick={() => void sendResetLink()}
            >
              Forgot Your Password?
            </BusyButton>
          )}
        </div>
      </form>
      {checking && ways && (
        <ConfirmIdentity
          ways={ways}
          onClose={() => setChecking(false)}
          onConfirmed={() => {
            setChecking(false);
            setFirst.mutate(chosen);
          }}
        />
      )}
    </div>
  );
};

export default PasswordSection;
