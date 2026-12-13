import { localIsoDay, longDayInZone, shortDayInZone } from '../../lib/utc';

/** Today in the browser's own calendar. */
export const today = (): string => localIsoDay(new Date());

/** A day as people say it: "4 March 2026". It is a calendar day, read at UTC midnight, so no zone shifts it. */
export const dayWords = (day: string): string => longDayInZone(new Date(`${day}T00:00:00Z`), 'UTC');

/** A day in short words: "1 Oct 2026". Read at UTC midnight, so no zone shifts it. */
export const shortDayWords = (day: string): string =>
  shortDayInZone(new Date(`${day}T00:00:00Z`), 'UTC');

/** A range in short words: "1 Oct 2026 to 30 Oct 2026", or the placeholder when it has no end. "to" is spelled out, not a dash, so a name holds the visible text and reads in words (WCAG 2.5.3). */
export const rangeWords = (from: string, to: string, placeholder: string): string => {
  if (from && to && from === to) return shortDayWords(from);
  if (from && to) return `${shortDayWords(from)} to ${shortDayWords(to)}`;
  if (from) return `From ${shortDayWords(from)}`;
  if (to) return `To ${shortDayWords(to)}`;
  return placeholder;
};

/** The calendar days from `from` to `to`, both counted: one for the same day. Read at UTC midnight, so a clock change shifts none. */
export const dayCount = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
