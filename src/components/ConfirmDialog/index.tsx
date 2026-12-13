'use client';

import { type ReactElement, useEffect, useId, useRef } from 'react';
import ConfirmAnswersRow from './answers';
import { giveFocusBack } from '../Modal/modal';
import { holdPage } from '../Modal/page-hold';
import type { ConfirmDialogProps } from './types';

// A yes-or-no question in a modal of its own, for a confirm with no form to ask over (claude-docs/
// components/confirm-dialog.md). An alert dialog: Escape and Cancel are the safe answer, and the focus
// lands on it, never on the confirm. The owner unmounts it, so the focus goes back to what opened it here.

const ConfirmDialog = ({
  title,
  question,
  confirmLabel,
  busyLabel,
  busy = false,
  tone = 'destructive',
  children,
  onConfirm,
  onClose,
  returnTo,
}: ConfirmDialogProps): ReactElement => {
  const ref = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const questionId = useId();
  const fallback = useRef(returnTo);
  useEffect(() => {
    fallback.current = returnTo;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const active = document.activeElement;
    const opener = active === document.body ? null : active;
    let cancelled = false;
    let release: (() => void) | undefined;
    if (!dialog.open) {
      release = holdPage();
      dialog.showModal();
      // After showModal(), which moves the focus itself, and in a microtask the cleanup can cancel.
      queueMicrotask(() => {
        if (!cancelled) cancel.current?.focus();
      });
    }
    return () => {
      cancelled = true;
      dialog.close();
      release?.();
      // Strict Mode's rehearsal leaves the dialog in the page; only a real unmount gives the focus back.
      if (dialog.isConnected) return;
      giveFocusBack(opener, fallback.current);
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="modal modal-dialog confirm-dialog"
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={questionId}
      // Escape is the safe answer: nothing is confirmed, and the owner closes it.
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id={titleId} className="confirm-dialog__title">
        {title}
      </h2>
      <p id={questionId} className="confirm-dialog__question">
        {question}
      </p>
      {children}
      <ConfirmAnswersRow
        label={confirmLabel}
        className={`btn btn--${tone}`}
        busyLabel={busyLabel}
        busy={busy}
        disabled={busy}
        onConfirm={onConfirm}
        safeRef={cancel}
        safeDisabled={busy}
        onSafe={onClose}
      />
    </dialog>
  );
};

export default ConfirmDialog;
