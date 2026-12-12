import { describe, expect, it } from 'vitest';
import { loadCompendium } from '@/db/seed/compendium/load';
import { fromRoot } from '../../../support/paths';
import { SAFETY_CLAIMS, TOXIC_WORDS, safetyNotesOf, wordingMatches } from './safety-wording';
import type { SafetyNote, ToxicException } from './types';

// The notes the owner has read and decided stay unflagged although they name poison: a source that says
// the thing is poisonous only to an animal that is neither a person nor a pet, for example.
const LOOKALIKE = 'the poison named is a lookalike plant or mushroom that is mistaken for it';
const CONTAMINANT = 'the poison named is a contaminant or adulterant, not the ingredient';
const OTHER_PLANTS = 'the poison named is in other plants of its kind, not this one';
const OIL = 'the oil carries the toxic mark, not the plant';
const ANIMALS = 'the poison named is to horses, farm animals or fish, not people or pets';

const exception = (path: string, target: string, reason: string): ToxicException => ({
  path: `ingredients/${path}.md`,
  target,
  reason,
});

const TOXIC_EXCEPTIONS: readonly ToxicException[] = [
  exception('botanical/bay-laurel-laurus-nobilis', 'entry', LOOKALIKE),
  exception('botanical/burdock-arctium-lappa', 'entry', LOOKALIKE),
  exception('botanical/caper-capparis-spinosa', 'entry', LOOKALIKE),
  exception('botanical/carrot-daucus-carota', 'entry', LOOKALIKE),
  exception('botanical/coltsfoot-tussilago-farfara', 'Leaf', LOOKALIKE),
  exception('botanical/comfrey-symphytum-officinale', 'entry', LOOKALIKE),
  exception('botanical/crocus-crocus', 'entry', LOOKALIKE),
  exception('botanical/gorse-ulex-europaeus', 'entry', LOOKALIKE),
  exception('botanical/purslane-portulaca-oleracea', 'entry', LOOKALIKE),
  exception('botanical/star-anise-illicium-verum', 'entry', LOOKALIKE),
  exception('botanical/watercress-nasturtium-officinale', 'entry', LOOKALIKE),
  exception('fungal/psilocybe-mushrooms-psilocybe', 'entry', LOOKALIKE),
  exception('fungal/psilocybe-mushrooms-psilocybe', 'Mushroom', LOOKALIKE),
  exception('fungal/puffball-lycoperdon-perlatum', 'entry', LOOKALIKE),
  exception('fungal/puffball-lycoperdon-perlatum', 'Mushroom', LOOKALIKE),
  exception('botanical/fox-nut-euryale-ferox', 'entry', CONTAMINANT),
  exception('botanical/turmeric-curcuma-longa', 'entry', CONTAMINANT),
  exception('botanical/wild-rice-zizania', 'entry', CONTAMINANT),
  exception('botanical/wild-rice-zizania', 'Seed', CONTAMINANT),
  exception('fungal/chinese-caterpillar-fungus-ophiocordyceps-sinensis', 'entry', CONTAMINANT),
  exception('zoological/honey-apis-mellifera', 'Wax', CONTAMINANT),
  exception('botanical/bean-phaseolus-vulgaris', 'entry', OTHER_PLANTS),
  exception('botanical/cactus-cactaceae', 'entry', OTHER_PLANTS),
  exception('botanical/tea-tree-melaleuca-alternifolia', 'entry', OIL),
  exception('botanical/wintergreen-gaultheria-procumbens', 'entry', OIL),
  exception('botanical/horsetail-equisetum-arvense', 'entry', ANIMALS),
  exception('botanical/hounds-tongue-cynoglossum-officinale', 'entry', ANIMALS),
  exception('botanical/prickly-ash-zanthoxylum-americanum', 'entry', ANIMALS),
  exception('botanical/vipers-bugloss-echium-vulgare', 'entry', ANIMALS),
  exception('botanical/vipers-bugloss-echium-vulgare', 'Herb', ANIMALS),
  exception('botanical/tamanu-calophyllum-inophyllum', 'Leaf', ANIMALS),
  exception('botanical/pepper-tree-schinus-molle', 'entry', ANIMALS),
  exception('botanical/aloe-aloe-vera', 'Sap', 'it makes other drugs more toxic'),
  exception(
    'botanical/areca-nut-areca-catechu',
    'entry',
    'fatal describes heart disease and stroke',
  ),
  exception('botanical/dill-anethum-graveolens', 'Oil', 'toxic to cells in a laboratory test'),
  exception('botanical/mango-mangifera-indica', 'entry', "poison is part of another plant's name"),
  exception('chemical/saltpetre-potassium-nitrate', 'entry', 'toxic fumes in a fire'),
  exception('botanical/fig-ficus-carica', 'entry', 'a listing in a database of poisonous plants'),
  exception(
    'botanical/boneset-eupatorium-perfoliatum',
    'entry',
    'a listing in a database of poisonous plants',
  ),
  exception(
    'zoological/honey-apis-mellifera',
    'Honey',
    'poisoning from the nectar of particular plants',
  ),
];

const loaded = loadCompendium(fromRoot('compendium'));
const notes = safetyNotesOf(loaded.files.filter((file) => file.status === 'approved'));

const where = (note: Pick<SafetyNote, 'path' | 'target'>) =>
  `${note.path} (${note.target === 'entry' ? 'entry' : `form ${note.target}`})`;

const isException = (note: SafetyNote) =>
  TOXIC_EXCEPTIONS.some(
    (exception) => exception.path === note.path && exception.target === note.target,
  );

describe('the safety notes of the approved compendium files', () => {
  it('are read, on entries and on forms, flagged and unflagged', () => {
    expect(notes.some((note) => note.target === 'entry')).toBe(true);
    expect(notes.some((note) => note.target !== 'entry')).toBe(true);
    expect(notes.some((note) => note.toxic)).toBe(true);
    expect(notes.some((note) => !note.toxic)).toBe(true);
  });

  it('never say the ingredient or form is safe', () => {
    const claims = notes.flatMap((note) =>
      wordingMatches(note.text, SAFETY_CLAIMS).map(
        ({ phrase, sentence }) => `${where(note)}: "${phrase}" in "${sentence}"`,
      ),
    );
    expect(claims).toEqual([]);
  });

  it('that say poisonous, toxic or fatal sit on a flagged entry or form', () => {
    const unflagged = notes
      .filter((note) => !note.toxic && !isException(note))
      .flatMap((note) =>
        wordingMatches(note.text, TOXIC_WORDS).map(
          ({ phrase, sentence }) => `${where(note)}: "${phrase}" in "${sentence}"`,
        ),
      );
    expect(unflagged).toEqual([]);
  });

  it('leave unflagged only where an owner-decided exception still applies', () => {
    const stale = TOXIC_EXCEPTIONS.filter((exception) => {
      const note = notes.find(
        (candidate) => candidate.path === exception.path && candidate.target === exception.target,
      );
      return (
        note === undefined || note.toxic || wordingMatches(note.text, TOXIC_WORDS).length === 0
      );
    }).map((exception) => `${where(exception)}: ${exception.reason}`);
    expect(stale).toEqual([]);
  });
});
