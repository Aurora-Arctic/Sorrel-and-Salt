import type { ReactElement } from 'react';
import type { ErrorDetailsProps } from './types';

const DETAILS_TITLE = 'Error Details';

// Read-only, so a group with a label rather than a disabled box: the sender cannot change what is sent.
export function ErrorDetails({ detail }: ErrorDetailsProps): ReactElement {
  return (
    <div className="field" role="group" aria-label={DETAILS_TITLE}>
      <span className="field__label">{DETAILS_TITLE}</span>
      <p className="field__hint">
        <code>{detail}</code>
      </p>
    </div>
  );
}
