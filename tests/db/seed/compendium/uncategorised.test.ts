import { describe, expect, it } from 'vitest';
import { uncategorisedFiles } from '@/db/seed/compendium/uncategorised';
import type { SeedCompendiumEntry, SeedCompendiumFile } from '@/db/seed/types';
import { fileOf, parsed, TESTWORT } from './files-fixture';

// The owner's list of entry files that name no category on the entry or on any form: the files the seed lands hidden
// (claude-docs/compendium/compendium-seed/README.md, "Shown or hidden").

const BASE = parsed(fileOf(TESTWORT));

function fileAt(
  path: string,
  edit: (entry: SeedCompendiumEntry) => void,
  status: SeedCompendiumFile['status'] = 'approved',
): SeedCompendiumFile {
  const entry = structuredClone(BASE.entry);
  edit(entry);
  return { ...BASE, path, status, entry };
}

const bareForms = (entry: SeedCompendiumEntry) => {
  for (const variant of entry.variants) delete variant.categories;
};

describe('uncategorisedFiles', () => {
  it('lists a file with no category on the entry or any form, and none that names one anywhere', () => {
    // Precondition: the fixture entry names categories on itself and on a form, so each case below removes them.
    expect(BASE.entry.categories?.length ?? 0).toBeGreaterThan(0);
    expect(BASE.entry.variants.some((variant) => (variant.categories?.length ?? 0) > 0)).toBe(true);

    const onEntry = fileAt('ingredients/botanical/on-entry.md', bareForms);
    const onForm = fileAt('ingredients/botanical/on-form.md', (entry) => {
      entry.categories = [];
    });
    const nowhere = fileAt('ingredients/botanical/nowhere.md', (entry) => {
      entry.categories = [];
      bareForms(entry);
    });
    const emptyForms = fileAt('ingredients/botanical/empty-forms.md', (entry) => {
      entry.categories = [];
      for (const variant of entry.variants) variant.categories = [];
    });
    const noForms = fileAt('ingredients/botanical/no-forms.md', (entry) => {
      entry.categories = [];
      entry.variants = [];
    });

    expect(uncategorisedFiles([onEntry, onForm, nowhere, emptyForms, noForms])).toEqual([
      { path: nowhere.path, status: 'approved' },
      { path: emptyForms.path, status: 'approved' },
      { path: noForms.path, status: 'approved' },
    ]);
  });

  // Every file under ingredients/ is listed, whatever its status, with that status, so the count of approved
  // files (the ones the seed writes) is read from the list rather than lost from it.
  it('lists a file of every status, carrying its status, in the order given', () => {
    const none = (entry: SeedCompendiumEntry) => {
      entry.categories = [];
      bareForms(entry);
    };
    const files = [
      fileAt('ingredients/botanical/a-draft.md', none, 'draft'),
      fileAt('ingredients/botanical/b-approved.md', none, 'approved'),
      fileAt('ingredients/botanical/c-review.md', none, 'needs-review'),
    ];

    expect(uncategorisedFiles(files)).toEqual([
      { path: 'ingredients/botanical/a-draft.md', status: 'draft' },
      { path: 'ingredients/botanical/b-approved.md', status: 'approved' },
      { path: 'ingredients/botanical/c-review.md', status: 'needs-review' },
    ]);
  });

  it('lists nothing when every file names a category', () => {
    expect(uncategorisedFiles([BASE])).toEqual([]);
  });
});
