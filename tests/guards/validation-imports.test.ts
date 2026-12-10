import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { browserGraph, chain, runtimeSpecifiers } from '../support/import-graph';
import { REPO_ROOT } from '../support/paths';
import { sourceFiles } from '../support/repo-scan';

// Browser forms import the validation files, so a validation file that reaches a table definition carries the
// database library into the browser (claude-docs/modules.md). Type-only imports are erased and pass.

const DATABASE_LIBRARY = /^drizzle-orm(\/|$)/;
const VALIDATION_FILE = /^(src\/lib\/validation\.ts|src\/modules\/[^/]+\/validation\/.+\.tsx?)$/;

const importsDatabaseLibrary = (file: string): string[] =>
  runtimeSpecifiers(file).filter((specifier) => DATABASE_LIBRARY.test(specifier));

describe('no validation file imports the database library', () => {
  const entries = sourceFiles()
    .filter((file) => VALIDATION_FILE.test(file))
    .map((file) => join(REPO_ROOT, file));
  const graph = browserGraph(entries);

  it('walks from every validation file past the validation folders', () => {
    const named = entries.map((file) => relative(REPO_ROOT, file));
    const reached = [...graph.keys()].map((file) => relative(REPO_ROOT, file));
    expect(named).toContain('src/lib/validation.ts');
    expect(named).toContain('src/modules/ingredients/validation/ingredient.ts');
    expect(reached).toContain('src/modules/ingredients/schema/ingredient-enums.ts');
  });

  it('sees a database library import where a table file holds one', () => {
    const tableFile = join(REPO_ROOT, 'src/modules/help/schema/help-articles.ts');
    expect(importsDatabaseLibrary(tableFile)).toContain('drizzle-orm');
  });

  it('finds no runtime import of drizzle-orm in any file a validation file reaches', () => {
    const leaks = [...graph.keys()].flatMap((file) =>
      importsDatabaseLibrary(file).map((specifier) => `${chain(graph, file)} imports ${specifier}`),
    );
    expect(leaks).toEqual([]);
  });
});
