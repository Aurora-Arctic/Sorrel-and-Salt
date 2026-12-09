'use client';

import type { ReactElement } from 'react';

import { MESSAGE_MAX_LENGTH } from '../../modules/support/validation/limits';
import BusyButton from '../BusyButton';
import { PlainTextField } from '../Field/plain-text-field';
import { DiscardQuestion, useDiscardGuard } from '../Modal';
import Notice from '../Notice';
import { fieldMessage } from '../../lib/graphql-failure';
import type { SupportReplyShellProps } from './types';

/** The box, error notice, submit button and discard question every support message form shares. */
const SupportReplyShell = ({
  body,
  onBody,
  onSubmit,
  busy,
  shut = false,
  failure,
  label,
  placeholder,
  hint,
  required = false,
  submitLabel,
  busyLabel,
  above,
  below,
  actions,
  questions,
}: SupportReplyShellProps): ReactElement => {
  const discard = useDiscardGuard(body.trim() !== '');
  const tooLong = body.trim().length > MESSAGE_MAX_LENGTH;

  return (
    <form className="form support-detail__reply" noValidate onSubmit={onSubmit}>
      {above}
      {failure.alert && <Notice kind="error">{failure.alert}</Notice>}
      <PlainTextField
        name="body"
        label={label}
        required={required}
        multiline
        rows={4}
        placeholder={placeholder}
        hint={hint}
        limit={MESSAGE_MAX_LENGTH}
        disabled={shut || busy}
        value={body}
        error={fieldMessage(failure, 'body')}
        onChange={onBody}
      />
      {below}
      <div className="support-detail__actions">
        <BusyButton
          type="submit"
          className="btn btn--solid"
          disabled={shut || body.trim() === '' || tooLong || busy}
          busy={busy}
          busyLabel={busyLabel}
        >
          {submitLabel}
        </BusyButton>
        {actions}
      </div>
      {discard.asking && <DiscardQuestion guard={discard} />}
      {questions}
    </form>
  );
};

export default SupportReplyShell;
