import { MS_PER_DAY } from './duration';

/** The no-break space between a 12-hour time and its am or pm, so a line never breaks between them. */
export const TIME_PERIOD_SPACE = '\u00a0';

/** The date's parts by type, with an empty string for one the options leave out, so no caller depends on a locale's separators. */
function partsOf(at: Date, options: Intl.DateTimeFormatOptions): (type: string) => string {
  const parts = new Intl.DateTimeFormat('en-GB', options).formatToParts(at);
  return (type) => parts.find((p) => p.type === type)?.value ?? '';
}

/** The hour and minute options of every 12-hour time below, read back by `clockOf`. */
const CLOCK_OPTIONS = {
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h12',
} as const satisfies Intl.DateTimeFormatOptions;

/** A 12-hour time as `2:05 pm`, from parts made with `CLOCK_OPTIONS`; the am or pm is lower case and never breaks from the time. */
function clockOf(part: (type: string) => string): string {
  return `${part('hour')}:${part('minute')}${TIME_PERIOD_SPACE}${part('dayPeriod').toLowerCase()}`;
}

/** An instant to the minute as `28 August 2026, 12:00 am UTC`: for an expiry that is midnight UTC, so the server's zone must not move it. */
export function inUtc(at: Date): string {
  return `${longMinuteInZone(at, 'UTC')} UTC`;
}

/** A day in a time zone as `17 November 2026` (the viewer's own when none is given): for a date in a sentence. */
export function longDayInZone(at: Date, timeZone?: string): string {
  const part = partsOf(at, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  });
  return `${part('day')} ${part('month')} ${part('year')}`;
}

/** For a date that is midnight UTC, where the time says nothing. */
export function dayInUtc(at: Date): string {
  return longDayInZone(at, 'UTC');
}

/** For a date that is midnight UTC, where the time says nothing. */
export function isoDayInUtc(at: Date): string {
  return at.toISOString().slice(0, 10);
}

/** Built from parts so it never depends on a locale's separators. */
export function minuteInZone(at: Date, timeZone?: string): string {
  const part = partsOf(at, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h12',
    timeZone,
  });
  const period = part('dayPeriod').toLowerCase();
  return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}${TIME_PERIOD_SPACE}${period}`;
}

/** No zone suffix; the long form beside `minuteInZone`. */
export function longMinuteInZone(at: Date, timeZone?: string): string {
  const part = partsOf(at, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...CLOCK_OPTIONS,
    timeZone,
  });
  return `${part('day')} ${part('month')} ${part('year')}, ${clockOf(part)}`;
}

/** The instant a card chosen to last through `day` (`2027-01-29`) stops working: the end of that day in UTC-12, the last zone on Earth, so it never stops before its printed day is over anywhere. */
export function expiryOfDay(day: string): Date {
  const end = new Date(`${day}T12:00:00.000Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  return end;
}

/** The chosen day's midnight UTC, read back from a stored expiry: format it in UTC to print the day. */
export function printedDateOf(expiresAt: Date): Date {
  return new Date(expiresAt.getTime() - 36 * 60 * 60 * 1000);
}

export function printedDayOf(expiresAt: Date): string {
  return isoDayInUtc(printedDateOf(expiresAt));
}

/** An instant's day in a time zone as `30 Oct 2026` (the viewer's own when none is given): for a list's date column. */
export function shortDayInZone(at: Date, timeZone?: string): string {
  const part = partsOf(at, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  });
  return `${part('day')} ${part('month')} ${part('year')}`;
}

/** An instant to the minute as `30 Oct, 2:01 pm` in a time zone (the viewer's own when none is given): for a thread's entries. */
export function shortMinuteInZone(at: Date, timeZone?: string): string {
  const part = partsOf(at, {
    day: 'numeric',
    month: 'short',
    ...CLOCK_OPTIONS,
    timeZone,
  });
  return `${part('day')} ${part('month')}, ${clockOf(part)}`;
}

/** An instant's day in a time zone as `3 Oct` (the viewer's own when none is given): for a day in the current year. */
export function shortDayNoYearInZone(at: Date, timeZone?: string): string {
  const part = partsOf(at, { day: 'numeric', month: 'short', timeZone });
  return `${part('day')} ${part('month')}`;
}

/** An instant to the minute as `30 Oct 2026, 11:05 pm` in a time zone (the viewer's own when none is given): for a time that may fall in another year. */
export function shortMinuteWithYearInZone(at: Date, timeZone?: string): string {
  const part = partsOf(at, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...CLOCK_OPTIONS,
    timeZone,
  });
  return `${part('day')} ${part('month')} ${part('year')}, ${clockOf(part)}`;
}

/** The time of day in UTC as `2:05 pm UTC`: for a time that must read the same wherever it is seen. */
export function utcClockTime(at: Date): string {
  return `${clockOf(partsOf(at, { ...CLOCK_OPTIONS, timeZone: 'UTC' }))} UTC`;
}

/** The time of day in the viewer's zone as `2:02 pm`: for a moment from this sitting, where a date would be noise; browser only. */
export function clockTime(at: Date): string {
  return clockOf(partsOf(at, CLOCK_OPTIONS));
}

/** An instant to the minute in UTC as `2026-10-30 14:05 UTC`: how a time-out's end is named, so the same words read the same everywhere. */
export function utcMinute(at: Date): string {
  return `${at.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

/** Whether `text` is written `YYYY-MM-DD`. The shape only: the range of the month and day is its caller's to check. */
export const isCalendarDay = (text: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(text);

/** What a refused day says, wherever the rule is applied. */
export const CALENDAR_DAY_MESSAGE = 'Give the day as YYYY-MM-DD';

/** Whether `text` is a day that exists, written `YYYY-MM-DD`: the one rule behind `CalendarDay` and the typed day boxes. It uses no schema library, so a client component can import it. */
export function isRealCalendarDay(text: string): boolean {
  if (!isCalendarDay(text)) return false;
  const at = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === text;
}

const RELATIVE_UNITS: readonly (readonly [Intl.RelativeTimeFormatUnit, number])[] = [
  ['year', 365 * MS_PER_DAY],
  ['month', 30 * MS_PER_DAY],
  ['week', 7 * MS_PER_DAY],
  ['day', MS_PER_DAY],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
];

/** How long before `now` an instant was, in the largest whole unit, as `3 days ago`: under a minute, or ahead of the clock, it reads `just now`. Browser only, as it uses the reader's clock. */
export function relativePhrase(at: Date, now: Date = new Date()): string {
  const elapsed = now.getTime() - at.getTime();
  const format = new Intl.RelativeTimeFormat('en-GB', { numeric: 'always' });
  for (const [unit, size] of RELATIVE_UNITS) {
    if (elapsed >= size) return format.format(-Math.floor(elapsed / size), unit);
  }
  return 'just now';
}

/** A date's own calendar day, in the viewer's zone, as `2026-01-05`: for a day box's value, where the UTC day would be wrong near midnight. */
export function localIsoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** How a pause or time-out ends, as a phrase after its subject: "until <date>", or `noEnd` where it has no end. */
export function untilPhrase(
  until: Date | null,
  timeZone?: string,
  noEnd = 'with no end date',
): string {
  return until ? `until ${longMinuteInZone(until, timeZone)}` : noEnd;
}
