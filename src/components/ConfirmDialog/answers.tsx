import type { ReactElement } from 'react';
import BusyButton from '../BusyButton';
import type { ConfirmAnswersRowProps } from './types';

// The row under a yes-or-no question: the confirm, an optional second confirm, and the safe answer
// that comes last. One row for the confirm dialog, the confirmation over a form and the discard
// question, so the buttons keep one order, one style and one busy state (claude-docs/components/confirm-dialog.md).

const ConfirmAnswersRow = ({
  label,
  className = 'btn btn--destructive',
  busyLabel,
  busy = false,
  disabled = false,
  describedBy,
  confirmRef,
  onConfirm,
  also,
  safeLabel = 'Cancel',
  safeRef,
  safeDisabled = false,
  onSafe,
}: ConfirmAnswersRowProps): ReactElement => (
  <div className="modal__actions">
    <BusyButton
      ref={confirmRef}
      className={className}
      aria-describedby={describedBy}
      disabled={disabled}
      busy={busy}
      busyLabel={busyLabel}
      onClick={onConfirm}
    >
      {label}
    </BusyButton>
    {also && (
      <BusyButton
        className="btn btn--destructive"
        disabled={also.disabled}
        busy={also.busy}
        busyLabel={also.busyLabel}
        onClick={also.onClick}
      >
        {also.label}
      </BusyButton>
    )}
    <button
      ref={safeRef}
      type="button"
      className="btn btn--quiet"
      disabled={safeDisabled}
      onClick={onSafe}
    >
      {safeLabel}
    </button>
  </div>
);

export default ConfirmAnswersRow;
