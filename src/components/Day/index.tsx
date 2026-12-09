import type { ReactElement } from 'react';
import { dayInUtc, shortDayInZone } from '../../lib/utc';

/** A moment shown as its UTC day, `17 Nov 2026` (the month in full with `long`), in a `<time>` that carries the full instant. */
const Day = ({ at, long = false }: { at: Date; long?: boolean }): ReactElement => (
  <time className="day" dateTime={at.toISOString()}>
    {long ? dayInUtc(at) : shortDayInZone(at, 'UTC')}
  </time>
);

export default Day;
