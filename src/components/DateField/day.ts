import { localIsoDay, longDayInZone, shortDayInZone } from '../../lib/utc';

/** Today in the browser's own calendar. */
export const today = (): string => localIsoDay(new Date());

/** A day as people say it: "4 March 2026". It is a calendar day, read at UTC midnight, so no zone shifts it. */
export const dayWords = (day: string): string => longDayInZone(new Date(`${day}T00:00:00Z`), 'UTC');

/** A day in short words: "1 Oct 2026". Read at UTC midnight, so no zone shifts it. */
export const shortDayWords = (day: string): string =>
  shortDayInZone(new Date(`${day}T00:00:00Z`), 'UTC');

/** The calendar days from `from` to `to`, both counted: one for the same day. Read at UTC midnight, so a clock change shifts none. */
export const dayCount = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
