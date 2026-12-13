export interface DayRange {
  from: string;
  to: string;
}

export interface QuickPick {
  label: string;
  range: () => DayRange;
}

export interface DateRangeFieldProps {
  id: string;
  /** The id of the label element, so the button reads "Minted, 1 Oct 2026 to 30 Oct 2026". */
  labelledBy: string;
  label: string;
  from: string;
  to: string;
  onChange: (range: DayRange) => void;
  quickPicks?: QuickPick[];
  min?: string;
  max?: string;
  placeholder?: string;
  /** Whether the range mostly looks back, so the calendar opens on the month before as well. */
  past?: boolean;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

export interface RangeEndsProps {
  from: string;
  to: string;
  /** Whether the next calendar pick completes a range, so End is the box waited on. */
  awaitingEnd: boolean;
  min?: string;
  max?: string;
  /** Sets the range from a typed end; the box reports the error returned. */
  onStart: (day: string) => string | undefined;
  onEnd: (day: string) => string | undefined;
}

/** Which edge of the field the two-month popover lines up with, or none where two months fit on neither. */
export type TwoMonthAlign = 'start' | 'end' | null;
