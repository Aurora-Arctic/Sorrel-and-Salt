'use client';

import type { ReactElement } from 'react';
import { MESSAGE_MAX_LENGTH, SUBJECT_MAX_LENGTH } from '../../modules/support/validation/limits';
import { PlainTextField } from '../Field/plain-text-field';
import type { SupportMessageFieldsProps } from './types';

/** The Subject and Message boxes both support request forms draw, with the warning about private information. */
export const SupportMessageFields = ({
  subject,
  message,
  onSubject,
  onMessage,
  subjectError,
  messageError,
  disabled,
  between,
}: SupportMessageFieldsProps): ReactElement => (
  <>
    <PlainTextField
      name="subject"
      label="Subject"
      required
      placeholder="Add a Subject"
      autoComplete="off"
      limit={SUBJECT_MAX_LENGTH}
      disabled={disabled}
      value={subject}
      error={subjectError}
      onChange={onSubject}
    />
    {between}
    <PlainTextField
      name="message"
      label="Message"
      required
      multiline
      rows={6}
      placeholder="Write a Message"
      note={
        <span className="field__warning">
          Don’t include passwords, payment details, or other private information.
        </span>
      }
      limit={MESSAGE_MAX_LENGTH}
      disabled={disabled}
      value={message}
      error={messageError}
      onChange={onMessage}
    />
  </>
);
