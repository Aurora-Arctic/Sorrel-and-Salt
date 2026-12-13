import type { ReactElement, ReactNode } from 'react';
import Skeleton from '.';
import SkeletonText from './text';
import { cx } from '@/lib/class-names';

// A form field drawn before the form arrives: the field's own classes and fixed words, with the control as a block, so
// every label row, hint and control stands where the real ones will. Hidden from assistive technology by the host.

/** A field's label row: its words, the required mark, and the ⓘ that holds a hint. */
export const FieldLabel = ({
  children,
  required,
  tip,
}: {
  children: string;
  required?: boolean;
  tip?: boolean;
}): ReactElement => (
  <div className="field__label-row">
    <span className="field__label">
      {children}
      {required && <span className="field__required">*</span>}
    </span>
    {tip && (
      <span className="info-tip">
        <span className="info-tip__button">
          <svg viewBox="0 0 16 16" focusable="false">
            <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </span>
      </span>
    )}
  </div>
);

/** A note under a label, its words drawn as bars at their own size. */
export const FieldHint = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}): ReactElement => (
  <p className={cx('field__hint', className)}>
    <SkeletonText>{children}</SkeletonText>
  </p>
);

/** One field: label row, optional note, a control block (`className` sizes it, as a taller box for a text area), then `after`. */
export const FieldFace = ({
  label,
  required,
  tip,
  note,
  after,
  className,
}: {
  label: string;
  required?: boolean;
  tip?: boolean;
  note?: string;
  after?: ReactNode;
  className?: string;
}): ReactElement => (
  <div className={cx('field', className)}>
    <FieldLabel required={required} tip={tip}>
      {label}
    </FieldLabel>
    {note && <FieldHint>{note}</FieldHint>}
    <Skeleton shape="block" quiet />
    {after}
  </div>
);
