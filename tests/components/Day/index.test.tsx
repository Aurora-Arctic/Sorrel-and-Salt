import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Day from '@/components/Day';

const AT = new Date('2026-11-17T23:30:00.000Z');

describe('Day', () => {
  it('prints the UTC day with a short month and carries the full instant', () => {
    render(<Day at={AT} />);

    expect(screen.getByText('17 Nov 2026')).toHaveAttribute('datetime', '2026-11-17T23:30:00.000Z');
  });

  it('prints the month in full when asked for the long form', () => {
    render(<Day at={AT} long />);

    expect(screen.getByText('17 November 2026')).toBeInTheDocument();
  });
});
