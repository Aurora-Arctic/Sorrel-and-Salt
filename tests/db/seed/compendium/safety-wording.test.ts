import { describe, expect, it } from 'vitest';
import { SAFETY_CLAIMS, TOXIC_WORDS, wordingMatches } from './safety-wording';

const claims = (text: string) => wordingMatches(text, SAFETY_CLAIMS).map(({ phrase }) => phrase);
const toxic = (text: string) => wordingMatches(text, TOXIC_WORDS).map(({ phrase }) => phrase);

describe('the safety-claim wording', () => {
  it.each([
    ['Testwort is safe in small amounts.', 'safe'],
    ['Kynes says Testwort can be safely taken as a tea.', 'safely'],
    ['Testwort is relatively safe, but the seeds irritate the gut.', 'safe'],
    ['Generally regarded as safe; avoid Testwort in pregnancy.', 'Generally regarded as safe'],
    ['Testwort is generally recognised as safe.', 'generally recognised as safe'],
    ['Testwort is GRAS in the United States.', 'GRAS'],
    ['Testwort is non-toxic.', 'non-toxic'],
    ['Testwort is nontoxic to cats.', 'nontoxic'],
    ['Testwort is Non-Toxic.', 'Non-Toxic'],
    ['Testwort has no known hazards.', 'no known hazards'],
    ['Testwort is free of known hazards.', 'free of known hazards'],
    ['Testwort has negligible toxicity.', 'negligible toxicity'],
    ['AHPA safety class 1.', 'AHPA safety class 1'],
    ['Testwort is Safety Class 1 in AHPA.', 'Safety Class 1'],
    ['AHPA classes 2b and 1 apply to Testwort.', 'AHPA classes 2b and 1'],
    ['AHPA safety class 2d; interaction class A.', 'interaction class A'],
    ['AHPA safety classes 2a and 2c (its interaction class is A).', 'interaction class is A'],
    [
      'AHPA gives Testwort class 2b, with A as its interaction class.',
      'A as its interaction class',
    ],
  ])('fails "%s" on "%s"', (note, phrase) => {
    expect(claims(note)).toContain(phrase);
  });

  it('fails a note that states a hazard beside its claim', () => {
    expect(claims('Testwort is safe for adults; Kynes says avoid it in pregnancy.')).not.toEqual(
      [],
    );
  });

  it.each([
    'Testwort is not safe in pregnancy.',
    'Testwort is not very safe in large doses.',
    'Grieve calls Testwort unsafe to take inwardly.',
    'A test found lead above safe limits in Testwort powder.',
    'There is no safe dose of Testwort.',
    'Its safety in pregnancy has not been established.',
    'Testwort is edible when cooked.',
    'The root of Testwort is not edible.',
    'Testwort grows in grass and among grasses.',
    'Testwort was sold at Mardi Gras.',
    'AHPA safety class 2b.',
    'AHPA safety class 2b, 2c, 2d. Not for children under 12.',
    'AHPA safety class 3: only under the supervision of a qualified expert.',
    'AHPA interaction class B.',
    'Kynes cautions that Testwort is toxic to cats.',
  ])('passes "%s"', (note) => {
    expect(claims(note)).toEqual([]);
  });

  it('names the sentence a claim sits in', () => {
    expect(
      wordingMatches(
        'Kynes says avoid Testwort in pregnancy. It is GRAS. Grieve agrees.',
        SAFETY_CLAIMS,
      ),
    ).toEqual([{ phrase: 'GRAS', sentence: 'It is GRAS.' }]);
  });
});

describe('the poison wording', () => {
  it.each([
    ['Kynes cautions that Testwort is poisonous if eaten.', 'poisonous'],
    ['Poisoning by Testwort has been reported in cattle.', 'Poisoning'],
    ['Testwort is a poison.', 'poison'],
    ['Testwort is toxic to cats and dogs.', 'toxic'],
    ['Testwort can be fatal if swallowed.', 'fatal'],
    ['Grieve calls Testwort a deadly plant.', 'deadly'],
    ['A lethal dose of Testwort is small.', 'lethal'],
  ])('finds "%s" by "%s"', (note, phrase) => {
    expect(toxic(note)).toContain(phrase);
  });

  it.each([
    'Testwort is non-toxic.',
    'Testwort may irritate the skin.',
    'Avoid Testwort in pregnancy.',
  ])('finds nothing in "%s"', (note) => {
    expect(toxic(note)).toEqual([]);
  });
});
