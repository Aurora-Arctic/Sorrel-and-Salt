import type { ReactNode } from 'react';

import type { SupportAbout } from '@/modules/support';

export type { SupportAbout };

export interface SupportFormProps {
  about?: SupportAbout;
  errorCode?: number;
  errorReference?: string;
  /** The error's name and message, shown to the sender read-only and sent with the request. */
  errorDetail?: string;
  path: string;
  /** Closes the dialog the form sits in; left out on a page, where the form has no Cancel. */
  onDone?: () => void;
}

export interface ErrorDetailsProps {
  detail: string;
}

export interface SupportMessageFieldsProps {
  subject: string;
  message: string;
  onSubject: (next: string) => void;
  onMessage: (next: string) => void;
  /** The problem to show beside each box. */
  subjectError?: string;
  messageError?: string;
  disabled: boolean;
  /** Between the subject and the message. */
  between?: ReactNode;
}
