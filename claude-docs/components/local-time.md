# LocalTime

`src/components/LocalTime/` — an instant to the minute, as `30 Oct 2026, 2:05 pm`, in a `<time>` whose
`datetime` carries the full instant. `timeZone` prints in a given zone instead of the viewer's own, for
tests and stories (tests pass an explicit zone, never the machine's). `long` prints `28 August 2026, 12:00 am`;
`short="day"` prints `30 Oct 2026` and `short="minute"` prints `30 Oct, 2:05 pm`.

## How it avoids a hydration mismatch

The server cannot know the viewer's zone. The server render and the hydration render print UTC; once the
page has hydrated, the component prints the viewer's zone. It reads the zone through
`useSyncExternalStore` with a server snapshot, so React does the swap itself and there is no mismatch
and no `suppressHydrationWarning`. The text carries no zone label. The read is `useLocalTime`
(`use-local-time.ts`), shared with text that cannot be a `<time>`: the Support and Access crosses' tips and
hidden words (`UntilMark`, [`user-list.md`](user-list.md)) print the same way.

The formatters are in `src/lib/utc.ts`, beside `inUtc` and `dayInUtc`. `inUtc` (12-hour, with a UTC
suffix, as `30 October 2026, 2:05 pm UTC`) is for server-built sentences that cannot know the viewer's
zone, such as the compendium redirect refusal and the time-out refusal. The `...InZone` formatters build the
text from `Intl.DateTimeFormat` parts, so no locale's separators leak in; midnight is `12:00 am`. The minutes and the am or pm are joined by a no-break space (`TIME_PERIOD_SPACE`,
U+00A0), so a narrow line never leaves the am or pm alone; every 12-hour formatter there uses it.

## Where it is used

The three invitation tables (admin, pending and received, with `long`), the invitation cards tables (see
[admin-cards](admin-cards.md)) and the Privilege Changes When column. A UTC day with no time, such as the
cards' Expires, is a plain `<time>` with `isoDayInUtc` instead.
