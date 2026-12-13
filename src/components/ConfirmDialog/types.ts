import type { ReactNode, Ref } from 'react';

export interface ConfirmAnswersRowProps {
  /** The confirm's text. */
  label: ReactNode;
  /** The confirm's button style, `btn btn--destructive` unless the answer can be taken back. */
  className?: string;
  /** The confirm's text while its write runs; absent for a confirm that is never busy. */
  busyLabel?: string;
  busy?: boolean;
  /** The confirm is off, though nothing may be running. */
  disabled?: boolean;
  /** The id of the warning the confirm is described by. */
  describedBy?: string;
  confirmRef?: Ref<HTMLButtonElement>;
  onConfirm: () => void;
  /** A second confirm beside the first, whose action cannot be taken back. */
  also?: {
    label: string;
    busyLabel: string;
    busy: boolean;
    disabled?: boolean;
    onClick: () => void;
  };
  /** The safe answer's text. */
  safeLabel?: string;
  safeRef?: Ref<HTMLButtonElement>;
  safeDisabled?: boolean;
  onSafe: () => void;
}

export interface ConfirmDialogProps {
  /** The dialog's name: "Delete Spell". */
  title: string;
  /** The question, the thing it names in bold. */
  question: ReactNode;
  /** The confirm's text, the verb: "Delete". */
  confirmLabel: string;
  /** The confirm's text while the write runs: "Deleting". */
  busyLabel: string;
  /** The write is running: the confirm is busy and Cancel is held. */
  busy?: boolean;
  /** The confirm's button style; `destructive` unless the answer can be taken back. */
  tone?: 'destructive' | 'solid';
  /** Under the question: a warning or a refusal. */
  children?: ReactNode;
  onConfirm: () => void;
  onClose: () => void;
  /** Where the focus goes once it closes, if its opener is gone. */
  returnTo?: () => HTMLElement | null | undefined;
}
