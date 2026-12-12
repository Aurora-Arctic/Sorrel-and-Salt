import { relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadWorkflow } from '../support/github-workflow';
import { browserGraph, chain } from '../support/import-graph';
import { REPO_ROOT, fromRoot } from '../support/paths';

// The deploy reseeds the compendium only when a path in the `seed-changed` job's diff changes, so a seed
// file missing from that list ships its change to the code and never to the database.

const step = loadWorkflow('deploy.yml').jobs['seed-changed']?.steps?.find(
  (candidate) => candidate.id === 'diff',
);
const script = typeof step?.run === 'string' ? step.run : '';
const diffArgs = script.match(/git diff --name-only[^\n]*--\s*\\\n([\s\S]*?)\|\s*grep/)?.[1] ?? '';
const watched = diffArgs
  .split('\\')
  .map((path) => path.trim())
  .filter((path) => path !== '');

const covers = (path: string, file: string) =>
  path.endsWith('/') ? file.startsWith(path) : file === path;

// What `npm run db:seed:compendium` runs: the seed and the report it prints.
const ENTRIES = ['src/db/seed/compendium.ts', 'src/db/seed/compendium/report.ts'];
const graph = browserGraph(
  ENTRIES.map((entry) => fromRoot(entry)),
  { dynamic: false },
);
const seedFiles = [...graph.keys()]
  .map((file) => relative(REPO_ROOT, file))
  .filter((file) => file.startsWith('src/db/seed/') || file.startsWith('src/lib/'));

describe("the deploy's seed watch list", () => {
  it('is read from the seed-changed job, and the walk reaches the seed', () => {
    expect(watched).toContain('src/db/seed/compendium.ts');
    expect(watched).toContain('compendium/');
    expect(seedFiles).toContain('src/db/seed/compendium/load.ts');
    expect(seedFiles.some((file) => file.startsWith('src/lib/'))).toBe(true);
  });

  it('covers every seed and lib file the compendium seed imports at runtime', () => {
    const unwatched = seedFiles
      .filter((file) => !watched.some((path) => covers(path, file)))
      .map((file) => chain(graph, fromRoot(file)));
    expect(unwatched).toEqual([]);
  });
});
