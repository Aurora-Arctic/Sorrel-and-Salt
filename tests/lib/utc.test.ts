import { describe, expect, it } from 'vitest';
import {
  clockTime,
  dayInUtc,
  expiryOfDay,
  inUtc,
  isCalendarDay,
  isoDayInUtc,
  localIsoDay,
  longDayInZone,
  longMinuteInZone,
  untilPhrase,
  printedDateOf,
  relativePhrase,
  shortDayNoYearInZone,
  shortMinuteInZone,
  shortMinuteWithYearInZone,
  utcClockTime,
} from '@/lib/utc';

describe('inUtc', () => {
  it('writes the day, the month in full, the year and a 12-hour time, in UTC', () => {
    expect(inUtc(new Date('2026-08-28T00:00:00.000Z'))).toBe('28 August 2026, 12:00\u00a0am UTC');
    expect(inUtc(new Date('2026-03-01T23:59:59.999Z'))).toBe('1 March 2026, 11:59\u00a0pm UTC');
  });
});

describe('isoDayInUtc', () => {
  it('writes the UTC day as YYYY-MM-DD', () => {
    expect(isoDayInUtc(new Date('2026-10-30T23:59:00.000Z'))).toBe('2026-10-30');
  });
});

describe('longMinuteInZone', () => {
  const at = new Date('2026-10-30T23:05:00.000Z');
  it('writes the day, the month in full, the year and a 12-hour time in the zone given, with no zone suffix', () => {
    expect(longMinuteInZone(at, 'UTC')).toBe('30 October 2026, 11:05\u00a0pm');
    expect(longMinuteInZone(at, 'Asia/Tokyo')).toBe('31 October 2026, 8:05\u00a0am');
    expect(longMinuteInZone(at, 'America/Los_Angeles')).toBe('30 October 2026, 4:05\u00a0pm');
  });
  it('writes midnight as 12:00 am and noon as 12:00 pm', () => {
    expect(longMinuteInZone(new Date('2026-08-28T00:00:00.000Z'), 'UTC')).toBe(
      '28 August 2026, 12:00\u00a0am',
    );
    expect(longMinuteInZone(new Date('2026-08-28T12:00:00.000Z'), 'UTC')).toBe(
      '28 August 2026, 12:00\u00a0pm',
    );
  });
});

describe('shortMinuteInZone', () => {
  it('writes day, short month, then h:mm am/pm in the zone given', () => {
    expect(shortMinuteInZone(new Date('2026-10-30T14:01:00.000Z'), 'UTC')).toBe(
      '30 Oct, 2:01\u00a0pm',
    );
  });
});

describe('shortMinuteWithYearInZone', () => {
  const at = new Date('2026-10-30T23:05:00.000Z');
  it('writes day, short month, year, then h:mm am/pm in the zone given, moving the day across midnight', () => {
    expect(shortMinuteWithYearInZone(at, 'UTC')).toBe('30 Oct 2026, 11:05\u00a0pm');
    expect(shortMinuteWithYearInZone(at, 'Asia/Tokyo')).toBe('31 Oct 2026, 8:05\u00a0am');
  });
  it('writes midnight as 12:00 am and noon as 12:00 pm', () => {
    expect(shortMinuteWithYearInZone(new Date('2026-10-30T00:00:00.000Z'), 'UTC')).toBe(
      '30 Oct 2026, 12:00\u00a0am',
    );
    expect(shortMinuteWithYearInZone(new Date('2026-10-30T12:00:00.000Z'), 'UTC')).toBe(
      '30 Oct 2026, 12:00\u00a0pm',
    );
  });
});

describe('utcClockTime', () => {
  it('writes the UTC time of day on a 12-hour clock, named as UTC', () => {
    expect(utcClockTime(new Date('2026-10-30T14:05:00.000Z'))).toBe('2:05\u00a0pm UTC');
    expect(utcClockTime(new Date('2026-10-30T00:00:00.000Z'))).toBe('12:00\u00a0am UTC');
  });
});

// A card's printed day is true everywhere only while it lasts to the end of that day in the last zone on Earth (UTC-12).
describe('expiryOfDay', () => {
  it('is 12:00 UTC on the day after the chosen day', () => {
    expect(expiryOfDay('2027-01-29').toISOString()).toBe('2027-01-30T12:00:00.000Z');
    expect(expiryOfDay('2027-12-31').toISOString()).toBe('2028-01-01T12:00:00.000Z');
  });
});

describe('printedDateOf', () => {
  it('reads back the day the expiry was chosen as, and round-trips', () => {
    expect(isoDayInUtc(printedDateOf(new Date('2027-01-30T12:00:00.000Z')))).toBe('2027-01-29');
    expect(isoDayInUtc(printedDateOf(expiryOfDay('2028-03-01')))).toBe('2028-03-01');
  });
});

describe('isCalendarDay', () => {
  it('accepts a day written YYYY-MM-DD', () => {
    expect(isCalendarDay('2026-11-10')).toBe(true);
  });

  it('checks the shape only, leaving the range to its caller', () => {
    expect(isCalendarDay('2026-13-45')).toBe(true);
  });

  it.each([
    '2026-1-10',
    '2026-11-1',
    '20261110',
    '2026/11/10',
    ' 2026-11-10',
    '2026-11-10 ',
    '2026-11-10T00:00',
    '',
  ])('refuses %j', (text) => expect(isCalendarDay(text)).toBe(false));
});

describe('relativePhrase', () => {
  const now = new Date('2026-10-21T12:00:00.000Z');
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const MIN = 60_000;

  it('picks the largest whole unit', () => {
    expect(relativePhrase(ago(5 * MIN), now)).toBe('5 minutes ago');
    expect(relativePhrase(ago(120 * MIN), now)).toBe('2 hours ago');
    expect(relativePhrase(ago(3 * 24 * 60 * MIN), now)).toBe('3 days ago');
    expect(relativePhrase(ago(14 * 24 * 60 * MIN), now)).toBe('2 weeks ago');
    expect(relativePhrase(ago(400 * 24 * 60 * MIN), now)).toBe('1 year ago');
  });

  it('reads just now under a minute and for a moment ahead of the clock', () => {
    expect(relativePhrase(ago(10_000), now)).toBe('just now');
    expect(relativePhrase(new Date(now.getTime() + 5 * MIN), now)).toBe('just now');
  });
});

describe('clockTime', () => {
  it('reads the time of day as hours and minutes on a 12-hour clock, with am or pm held to the time by a no-break space', () => {
    expect(clockTime(new Date(2026, 9, 27, 14, 2, 59))).toBe('2:02 pm');
    expect(clockTime(new Date(2026, 9, 27, 9, 5))).toBe('9:05 am');
    expect(clockTime(new Date(2026, 9, 27, 0, 30))).toBe('12:30 am');
  });
});

describe('localIsoDay', () => {
  it('writes the day of a date built from local parts as YYYY-MM-DD, late in the evening too', () => {
    expect(localIsoDay(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});

// An instant late on 17 November in UTC is already 18 November in Auckland (UTC+13 in summer).
const LATE_UTC = new Date('2026-11-17T23:30:00.000Z');

describe('longDayInZone', () => {
  it('writes the day, the month in full and the year in the zone given', () => {
    expect(longDayInZone(LATE_UTC, 'UTC')).toBe('17 November 2026');
    expect(longDayInZone(LATE_UTC, 'Pacific/Auckland')).toBe('18 November 2026');
  });

  it('is what dayInUtc writes when the zone is UTC', () => {
    expect(longDayInZone(LATE_UTC, 'UTC')).toBe(dayInUtc(LATE_UTC));
  });
});

describe('shortDayNoYearInZone', () => {
  it('writes the day and the short month, with no year, in the zone given', () => {
    expect(shortDayNoYearInZone(LATE_UTC, 'UTC')).toBe('17 Nov');
    expect(shortDayNoYearInZone(LATE_UTC, 'Pacific/Auckland')).toBe('18 Nov');
  });
});

describe('untilPhrase', () => {
  it('words an end as until its date in the zone', () => {
    const end = new Date('2999-01-01T12:00:00Z');
    expect(untilPhrase(end, 'UTC')).toBe(`until ${longMinuteInZone(end, 'UTC')}`);
  });

  it('words no end as no end date, or as the wording given', () => {
    expect(untilPhrase(null)).toBe('with no end date');
    expect(untilPhrase(null, 'UTC', 'while timed out with no end date')).toBe(
      'while timed out with no end date',
    );
  });
});
