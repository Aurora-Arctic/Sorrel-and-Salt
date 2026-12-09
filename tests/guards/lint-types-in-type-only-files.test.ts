import { describe, expect, it } from 'vitest';
import {
  TYPES_RULE,
  aliasProbe,
  brandProbe,
  derivedProbe,
  destructuredProbe,
  executorElsewhereProbe,
  exportedDefaultProbe,
  generatedProbe,
  interfaceProbe,
  nestedProbe,
  repositoryProbe,
  scriptsProbe,
  testsProbe,
  typeOnlyProbe,
  unrelatedTypeofProbe,
} from '../support/lint-probes/types-in-type-only-files';
import { diagnosticsAt, expectProbeFlagged } from '../support/repo-scan';

// A code file reads as behaviour, so a `type` or `interface` lives in a type-only file (claude-docs/modules.md,
// "Where types live"). The rule is lint's, `sorrel/types-in-type-only-files`; the probes are linted once by the unit project's setup.

describe('a type or interface is declared in a type-only file', () => {
  it.each([
    { probe: aliasProbe, declared: 'a type alias in src/' },
    { probe: interfaceProbe, declared: 'an interface in src/' },
    { probe: exportedDefaultProbe, declared: 'a default-exported interface' },
    { probe: scriptsProbe, declared: 'a type alias in scripts/' },
    { probe: testsProbe, declared: 'a type alias in tests/' },
    { probe: executorElsewhereProbe, declared: 'Executor outside the repository' },
    { probe: unrelatedTypeofProbe, declared: 'a typeof of an imported value' },
  ])('flags $declared in a code file', ({ probe }) => {
    expectProbeFlagged(probe, TYPES_RULE);
  });

  it.each([
    { probe: derivedProbe, kept: 'a type derived from a value of the same file' },
    { probe: destructuredProbe, kept: 'a type derived from a destructured value of the same file' },
    { probe: brandProbe, kept: 'a unique-symbol brand' },
    { probe: repositoryProbe, kept: 'Executor and Transaction in the repository' },
    { probe: typeOnlyProbe, kept: 'a type-only file' },
    { probe: nestedProbe, kept: 'a type inside a function or a declare global block' },
    { probe: generatedProbe, kept: 'a file codegen writes under src/gql/' },
  ])('leaves $kept alone', ({ probe }) => {
    // Precondition: the rule is live, so silence on this probe is the rule passing it.
    expect(diagnosticsAt(aliasProbe, TYPES_RULE)).toHaveLength(1);

    expect(diagnosticsAt(probe, TYPES_RULE)).toEqual([]);
  });
});
