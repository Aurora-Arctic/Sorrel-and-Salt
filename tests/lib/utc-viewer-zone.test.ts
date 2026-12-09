import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isoDayInUtc, localIsoDay, longDayInZone, shortDayNoYearInZone } from '@/lib/utc';

// The viewer's own zone is the machine's. Node reads TZ afresh when it changes, but only in a process of its own, not in a
// worker thread, so this file runs in the `dom` project's forks (DOM_TS in vitest.config.mts). It sets a zone whose day
// differs from UTC's and puts the old one back.

// 23:30 UTC on 17 November is 12:30 on 18 November in Auckland (UTC+13 in summer).
const LATE_UTC = new Date('2026-11-17T23:30:00.000Z');

describe('the viewer’s own zone', () => {
  const zone = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'Pacific/Auckland';
  });
  afterAll(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  it('runs in a zone whose day is ahead of UTC’s', () => {
    expect(LATE_UTC.getDate()).toBe(18);
    expect(isoDayInUtc(LATE_UTC)).toBe('2026-11-17');
  });

  it('gives localIsoDay the local day where isoDayInUtc gives the UTC one', () => {
    expect(localIsoDay(LATE_UTC)).toBe('2026-11-18');
  });

  it('gives longDayInZone and shortDayNoYearInZone the local day when no zone is given', () => {
    expect(longDayInZone(LATE_UTC)).toBe('18 November 2026');
    expect(shortDayNoYearInZone(LATE_UTC)).toBe('18 Nov');
  });
});
