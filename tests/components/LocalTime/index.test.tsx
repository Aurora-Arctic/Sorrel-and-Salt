import { renderToString } from 'react-dom/server';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LocalTime from '@/components/LocalTime';

const AT = new Date('2026-10-30T23:05:00.000Z');

describe('LocalTime', () => {
  it('prints the minute in the zone given and carries the full instant', () => {
    render(<LocalTime at={AT} timeZone="Asia/Tokyo" />);

    expect(screen.getByText('31 Oct 2026, 8:05 am')).toHaveAttribute(
      'datetime',
      '2026-10-30T23:05:00.000Z',
    );
  });

  it('prints the long form in the zone given, and in UTC on the server', () => {
    render(<LocalTime at={AT} timeZone="Asia/Tokyo" long />);

    expect(screen.getByText('31 October 2026, 8:05 am')).toBeInTheDocument();
    expect(renderToString(<LocalTime at={AT} timeZone="Asia/Tokyo" long />)).toContain(
      '30 October 2026, 11:05\u00a0pm',
    );
  });

  it('prints UTC on the server, whatever zone is asked for', () => {
    expect(renderToString(<LocalTime at={AT} timeZone="Asia/Tokyo" />)).toContain(
      '30 Oct 2026, 11:05\u00a0pm',
    );
  });

  it('prints the short day with its year when asked for the day', () => {
    render(<LocalTime at={AT} timeZone="Asia/Tokyo" short="day" />);

    expect(screen.getByText('31 Oct 2026')).toBeInTheDocument();
  });

  it('prints the short minute without a year when asked for the minute', () => {
    render(<LocalTime at={AT} timeZone="Asia/Tokyo" short="minute" />);

    expect(screen.getByText('31 Oct, 8:05 am')).toBeInTheDocument();
  });
});
