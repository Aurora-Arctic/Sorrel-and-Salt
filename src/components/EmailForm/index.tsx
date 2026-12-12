'use client';

import { EMAIL_TITLE } from './head';
import type { Route } from 'next';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, type ReactElement, useEffect, useState } from 'react';
import { useResultFocus } from '../../lib/use-result-focus';
import { validateEmailAddress } from '../../lib/email-address';
import { graphql } from '@/lib/graphql-document';
import { notDone, readGraphqlFailure } from '../../lib/graphql-failure';
import { graphqlRequest } from '../../lib/graphql-client';
import { fold } from '../../lib/text';
import { UNCONFIRMED_EMAIL } from '../../lib/sign-in';
import { EmailField, FormActions } from '../Field';
import Notice from '../Notice';
import PageHeader from '../PageHeader';
import type { EmailFormProps } from './types';
import { PendingLink } from '../../lib/navigation';

export const EMAIL_NOT_CHANGED = notDone('The email address', 'changed');

// The `/account/email` page's form and the account page's Email section (`embedded`): the address, its
// verification state, and a new one. Every submit sends mail rather than writing the row, so success
// names what was typed (claude-docs/components/email-form.md).

// A plain controlled input rather than react-hook-form: one field, and DESIGN.md §7's
// resolver pattern arrives with the shared Zod schemas.

const SetEmailDocument = graphql(`
  mutation SetEmail($email: String!, $next: String) {
    setEmail(email: $email, next: $next) {
      id
      email
    }
  }
`);

export const RESEND_DELAY_SECONDS = 60;

/** As the column stores it, so "unchanged" compares what the server would see. */
function normalise(input: string): string {
  return fold(input);
}

// The status line, one per state of the address: the only rendering of that
// state, so the tests read them from here rather than restating the words.
export const VERIFIED_STATUS = "Your email address is confirmed. We'll send your emails here.";
export const NO_EMAIL_STATUS = 'No email address yet. Enter the one we should write to.';
export const UNVERIFIED_STATUS = `${UNCONFIRMED_EMAIL} Open the link we sent you, or send a new one.`;
export const CHANGE_STATUS = "Enter a new email address and we'll send it a confirmation link.";

function statusLine(email: string, verified: boolean): string {
  if (email === '') return NO_EMAIL_STATUS;
  if (verified) return CHANGE_STATUS;
  return UNVERIFIED_STATUS;
}

const EmailForm = ({
  email,
  verified,
  confirmed = false,
  next,
  landing,
  error,
  waitSeconds = 0,
  embedded = false,
  accountPath,
}: EmailFormProps): ReactElement => {
  const [value, setValue] = useState(email);
  const [sentTo, setSentTo] = useState<string>();
  const [alert, setAlert] = useState(error);
  const [fieldError, setFieldError] = useState<string>();
  const { ref, settle } = useResultFocus<HTMLDivElement>();
  // When the submit may be pressed again, as a clock time so a tab left in the
  // background counts the real wait.
  const [cooldownUntil, setCooldownUntil] = useState<number | undefined>(() =>
    waitSeconds > 0 ? Date.now() + waitSeconds * 1000 : undefined,
  );
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (cooldownUntil === undefined) return;
    const tick = () => {
      const at = Date.now();
      setNow(at);
      if (at >= cooldownUntil) setCooldownUntil(undefined);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [cooldownUntil]);

  const secondsLeft =
    cooldownUntil === undefined ? 0 : Math.max(0, Math.ceil((cooldownUntil - now) / 1000));
  const coolingDown = secondsLeft > 0;

  const mutation = useMutation({
    mutationFn: (address: string) => graphqlRequest(SetEmailDocument, { email: address, next }),
    onSuccess: (_data, address) => {
      setSentTo(normalise(address));
      setCooldownUntil(Date.now() + RESEND_DELAY_SECONDS * 1000);
    },
    onError: (failure) => {
      const { field, alert: message } = readGraphqlFailure(failure, ['email'], EMAIL_NOT_CHANGED);
      setFieldError(field?.message);
      setAlert(message);
      settle();
    },
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    // A disabled submit stops a click, not a form submitted by other means.
    if (coolingDown) return;
    setSentTo(undefined);
    setAlert(undefined);
    const invalid = validateEmailAddress(normalise(value));
    setFieldError(invalid?.message);
    if (invalid) return settle();
    mutation.mutate(value);
  };

  // Standalone, the page's head: the heading and, as its lede, the line saying where
  // the address stands. Embedded, the section heads the form, and there is no confirmed
  // view: a followed link lands on the email page, never the account page.
  const head = (status: string) =>
    embedded ? (
      <p className="lede email-form__status">{status}</p>
    ) : (
      <PageHeader title={EMAIL_TITLE} lede={status} />
    );

  if (confirmed && !embedded) {
    return (
      <div className="email-form">
        {head(VERIFIED_STATUS)}
        <p className="email-form__address">{email}</p>
        <p className="email-form__continue">
          {/* Cast: `next` is whatever page sent us here, already run through
              safeReturnPath, so it is a same-site path but not a known route. */}
          <PendingLink className="btn btn--solid" href={(next as Route | undefined) ?? landing}>
            Continue
          </PendingLink>
          {accountPath && (
            <a className="btn btn--quiet" href={accountPath}>
              Continue to Account
            </a>
          )}
        </p>
      </div>
    );
  }

  const nothingToDo = verified && normalise(value) === email;

  return (
    <div className="email-form" ref={ref}>
      {head(statusLine(email, verified))}
      {alert && <Notice kind="error">{alert}</Notice>}
      {sentTo && (
        <Notice kind="success">
          If {sentTo} can be used, a link is on its way. Open it in this browser within an hour to
          confirm it.
        </Notice>
      )}
      {/* `noValidate`: every refusal is the server's, worded and placed like
          the rest, rather than the browser's own bubble. */}
      <form className="form" onSubmit={handleSubmit} noValidate>
        <EmailField
          // A new address: "email" would fill in the one the account has now.
          autoComplete="off"
          ignorePasswordManagers
          value={value}
          onChange={(next) => {
            setValue(next);
            setFieldError(undefined);
          }}
          error={fieldError}
        />
        <FormActions
          noun="Confirmation"
          label={coolingDown ? `Send Again in ${secondsLeft}s` : 'Send Confirmation'}
          busyLabel="Sending Confirmation"
          dirty={!nothingToDo && !coolingDown}
          submitting={mutation.isPending}
        />
      </form>
      {/* The way on for an account that can leave: an unverified one reaches
          no other page, so it is offered none. */}
      {accountPath && verified && !embedded && (
        <p className="email-form__continue">
          <a className="btn btn--quiet" href={accountPath}>
            Continue to Account
          </a>
        </p>
      )}
    </div>
  );
};

export default EmailForm;
