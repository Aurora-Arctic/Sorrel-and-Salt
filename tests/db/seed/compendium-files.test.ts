import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkCompendiumFiles, releaseBranch, RELEASE_BRANCHES } from '@/db/seed/compendium/guard';
import { loadCompendium } from '@/db/seed/compendium/load';
import { SOURCES } from '@/db/seed/sources';
import { fromRoot } from '../../support/paths';

const loaded = loadCompendium(fromRoot('compendium'));
const approved = loaded.files.filter((file) => file.status === 'approved');

function locatorsIn(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(locatorsIn);
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, inner]) =>
    key === 'locator' && typeof inner === 'string' ? [inner] : locatorsIn(inner),
  );
}

describe('the compendium files', () => {
  // The precondition every case below rests on: there is a corpus to check.
  it('hold approved entries, and read clean', () => {
    expect(approved.length).toBeGreaterThan(0);
    expect(loaded.issues).toEqual([]);
  });

  it('pass the guard locally, on each release branch, and on the branch this run is for', () => {
    expect(checkCompendiumFiles(loaded, { branch: null })).toEqual([]);
    for (const branch of RELEASE_BRANCHES) {
      expect(checkCompendiumFiles(loaded, { branch }), branch).toEqual([]);
    }
    expect(checkCompendiumFiles(loaded, { branch: releaseBranch() })).toEqual([]);
  });

  // Chicago's 18th edition (14.130) cites a reference-work entry "under" its
  // headword, where the 17th wrote the Latin "s.v.": a file written before
  // the change fails here when it merges.
  it('cite an entry "under" its headword, never "s.v."', () => {
    const locators = locatorsIn([loaded.files.map((file) => file.entry), loaded.sources, SOURCES]);
    expect(locators.filter((locator) => locator.startsWith('under "'))).not.toEqual([]);
    expect(locators.filter((locator) => /\bs\.\s*v\./i.test(locator))).toEqual([]);
  });

  // Read as text, not through the loader: a file the parser refuses never reaches `loaded.files`.
  describe('the citation audit', () => {
    const entryTexts = (
      readdirSync(fromRoot('compendium/ingredients'), {
        recursive: true,
        encoding: 'utf8',
      }) as string[]
    )
      .filter((path) => path.endsWith('.md') && path !== 'base.md')
      .map((path) => ({
        path,
        text: readFileSync(fromRoot('compendium/ingredients', path), 'utf8'),
      }));

    it('has settled every citation: no entry file carries nameBasis unaudited', () => {
      // The precondition: the scan found the entry files, and reads their name bases.
      expect(entryTexts.length).toBeGreaterThanOrEqual(approved.length);
      expect(entryTexts.some(({ text }) => /^\s*nameBasis: stated$/m.test(text))).toBe(true);
      expect(
        entryTexts
          .filter(({ text }) => /^\s*nameBasis: unaudited$/m.test(text))
          .map(({ path }) => path),
      ).toEqual([]);
    });

    it('keeps no list of unaudited files, and no baseline for one', () => {
      expect(existsSync(fromRoot('compendium/ingredients'))).toBe(true);
      expect(existsSync(fromRoot('compendium/unaudited.txt'))).toBe(false);
      expect(existsSync(fromRoot('tests/db/seed/compendium/unaudited-baseline.txt'))).toBe(false);
    });
  });
});
