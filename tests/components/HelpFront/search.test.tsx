import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import HelpFrontSearch from '@/components/HelpFront/search';
import { SEARCH_TEXT_MAX_LENGTH } from '@/lib/text-limits';

// The help search box on the results page: a search longer than the cap is searched by its first characters, and the
// box says so in its description; at the cap it says nothing.

const at = vi.hoisted(() => ({ q: '' }));
vi.mock('next/navigation', async () => ({
  ...(await import('../../support/next-navigation')),
  usePathname: () => '/help/search',
  useSearchParams: () => new URLSearchParams({ q: at.q }),
}));

const box = () => screen.getByRole('searchbox', { name: 'Search Help' });

describe('HelpFrontSearch', () => {
  it('describes the box when the search in the address was longer than the cap', () => {
    at.q = 'a'.repeat(SEARCH_TEXT_MAX_LENGTH + 1);
    render(<HelpFrontSearch />);

    expect(box()).toHaveAccessibleDescription();
  });

  it('leaves the box undescribed for a search at the cap', () => {
    at.q = 'a'.repeat(SEARCH_TEXT_MAX_LENGTH);
    render(<HelpFrontSearch />);

    // Precondition: the box holds the whole search, so the page could have read it.
    expect(box()).toHaveValue(at.q);
    expect(box()).not.toHaveAccessibleDescription();
  });
});
