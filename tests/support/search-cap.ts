import { cleanup } from '@testing-library/react';
import { expect, it } from 'vitest';
import { SEARCH_TEXT_MAX_LENGTH } from '@/lib/text-limits';
import type { Answer } from './graphql/types';
import type { MockedRead, PageSearch } from './types';
import { expectAnswerRefusedAt, searchTextOf, textOf } from './input-caps';

// The two shapes every search text is held to (`SEARCH_TEXT_MAX_LENGTH`): a GraphQL argument refuses one over the cap,
// and a page searches with the first characters up to the cap and says so under its box.

/** The two tests of a GraphQL search argument: answered at the cap, refused one over it, whatever the text is made of. */
export function itRefusesASearchOverTheCap(
  ask: (text: string) => Promise<Answer<unknown>>,
  path: readonly (string | number)[] = ['query'],
) {
  it.each([
    ['plain words', textOf],
    ['quoted phrases and exclusions', searchTextOf],
  ])('answers a search of %s at the cap, and refuses one over it', async (_kind, textOfLength) => {
    expect((await ask(textOfLength(SEARCH_TEXT_MAX_LENGTH))).errors).toBeUndefined();

    expectAnswerRefusedAt(
      await ask(textOfLength(SEARCH_TEXT_MAX_LENGTH + 1)),
      path,
      SEARCH_TEXT_MAX_LENGTH,
    );
  });
}

/** Every `key` an argument of these mocked reads was called with, whichever argument carries the filter. */
export const valuesIn =
  (key: string, ...reads: readonly MockedRead[]) =>
  (): unknown[] =>
    reads.flatMap(({ mock }) =>
      mock.calls.flatMap((args) =>
        args.flatMap((arg) =>
          typeof arg === 'object' && arg !== null && key in arg
            ? [(arg as Record<string, unknown>)[key]]
            : [],
        ),
      ),
    );

/** Every `query` these mocked reads were called with. */
export const queriesIn = (...reads: readonly MockedRead[]) => valuesIn('query', ...reads);

/**
 * What a box's description reads: the text of every element its `aria-describedby` names, bar its character count (a
 * live region), which is about length and says nothing of a cut.
 */
const descriptionOf = (element: HTMLElement) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.getElementById(id))
    .filter((named) => named?.getAttribute('aria-live') !== 'polite')
    .map((named) => named?.textContent ?? '')
    .join(' ');

/**
 * A type-ahead says nothing about cutting a long text. A box may carry a standing hint, so the check is that its
 * description after the long text is answered is what it was before typing, not that it has none. Call it before
 * typing; run what it returns once the long text has been answered.
 */
export function expectsTheCutUnsaid(box: () => HTMLElement): () => void {
  const beforeTyping = descriptionOf(box());
  return () => expect(descriptionOf(box()), 'the box after the cut').toBe(beforeTyping);
}

/**
 * The two tests of a page that reads a search from its address: a longer one reaches every read as its first
 * characters up to the cap and describes the box; one at the cap is read whole and leaves the box undescribed.
 */
export function itCutsALongSearch({ open, searched, box }: PageSearch) {
  // A box may carry a standing hint, so "described" is measured against the box under a short search.
  const shortSearchDescription = async () => {
    cleanup();
    await open('Testwort');
    expect(box()).toHaveValue('Testwort');
    return descriptionOf(box());
  };

  it('searches with the first characters up to the cap of a longer search, and describes the box', async () => {
    const kept = textOf(SEARCH_TEXT_MAX_LENGTH);

    await open(`${kept}${'b'.repeat(50)}`);

    expect(searched().length, 'the page searched').toBeGreaterThan(0);
    expect(new Set(searched())).toEqual(new Set([kept]));
    expect(box()).toHaveAccessibleDescription();
    const described = descriptionOf(box());
    expect(described).not.toBe(await shortSearchDescription());
  });

  it('searches with a search at the cap whole, and leaves the box undescribed', async () => {
    const whole = textOf(SEARCH_TEXT_MAX_LENGTH);

    await open(whole);

    expect(searched().length, 'the page searched').toBeGreaterThan(0);
    expect(new Set(searched())).toEqual(new Set([whole]));
    expect(box()).toHaveValue(whole);
    const described = descriptionOf(box());
    expect(described).toBe(await shortSearchDescription());
  });
}
