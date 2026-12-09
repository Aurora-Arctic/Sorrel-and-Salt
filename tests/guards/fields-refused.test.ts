import { describe, it } from 'vitest';
import { expectNamedOnlyIn, sourceFiles } from '../support/repo-scan';

// The refusal a form throws when the browser's own check refuses a save is written once, in src/lib, and the
// ingredient form and the spell builder import it.

const DEFINITION = 'src/lib/graphql-client-error.ts';

describe('fieldsRefused', () => {
  it('is defined in one file', () => {
    expectNamedOnlyIn(
      sourceFiles({ under: 'src/' }),
      /\b(?:const|function)\s+fieldsRefused\b/,
      [DEFINITION],
      { definition: DEFINITION },
    );
  });
});
