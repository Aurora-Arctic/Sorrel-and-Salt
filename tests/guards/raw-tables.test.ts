import { describe, expect, it } from 'vitest';
import { filesMatching, readSource, sourceFiles } from '../support/repo-scan';

// DataTable is the shared table (.claude/rules/components.md). A component that draws its own <table> instead says
// why in a comment naming DataTable, so the next reader knows the copy is deliberate.

const DEFINITION = 'src/components/DataTable/index.tsx';
const RAW_TABLE = /<table[\s>]/;
const IMPORTS_DATA_TABLE = /from '(?:\.\.\/DataTable|@\/components\/DataTable)['/]/;
const SAYS_WHY = /^\s*(?:\/\/|\/?\*|\{\/\*).*\bDataTable\b/m;

describe('a component drawing a raw <table>', () => {
  it('uses DataTable, or says in a comment why not', () => {
    const components = sourceFiles({ under: 'src/components/', extension: /\.tsx$/ }).filter(
      (file) => !file.endsWith('.stories.tsx'),
    );
    const raw = filesMatching(components, RAW_TABLE);

    // Precondition: the scan reached the shared table and at least one other raw table.
    expect(raw).toContain(DEFINITION);
    expect(raw.length).toBeGreaterThan(1);

    const unexplained = raw.filter(
      (file) =>
        file !== DEFINITION &&
        !IMPORTS_DATA_TABLE.test(readSource(file)) &&
        !SAYS_WHY.test(readSource(file)),
    );
    expect(unexplained).toEqual([]);
  });
});
