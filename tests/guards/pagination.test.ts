import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getNamedType, getNullableType, isListType, isObjectType } from 'graphql';
import { describe, expect, inject, it } from 'vitest';
import { schema } from '@/graphql/schema';
import { lineAt, readSource, sourceFiles } from '../support/repo-scan';

// CLAUDE.md rule 8's guard (claude-docs/graphql/pagination.md, "Pagination"), read off the built schema: a list query declared without the helper fails here, in its own diff.
// That `t.connection` is called only inside the helper is lint's (`sorrel/pagination-helper` in `.oxlintrc.json`).

describe('every list query paginates through the one helper', () => {
  // Nested lists on an object stay bare: they are bounded by their parent.
  it('declares no Query field as a bare list', () => {
    const fields = Object.values(schema.getQueryType()?.getFields() ?? {});
    // Precondition: an empty Query type has no bare list either.
    expect(fields.length).toBeGreaterThan(5);

    const bare = fields
      .filter((field) => isListType(getNullableType(field.type)))
      .map((field) => `Query.${field.name}`);

    expect(bare).toEqual([]);
  });

  it('lets every connection be sized and resumed', () => {
    const connections: string[] = [];
    const unsized: string[] = [];
    for (const type of Object.values(schema.getTypeMap())) {
      if (!isObjectType(type) || type.name.startsWith('__')) continue;
      for (const field of Object.values(type.getFields())) {
        if (!getNamedType(field.type).name.endsWith('Connection')) continue;
        connections.push(`${type.name}.${field.name}`);
        const args = field.args.map((arg) => arg.name);
        if (!args.includes('first') || !args.includes('after')) {
          unsized.push(`${type.name}.${field.name}`);
        }
      }
    }
    // Precondition: the sweep found the connections it checks.
    expect(connections.length).toBeGreaterThan(5);

    expect(unsized).toEqual([]);
  });
});

describe('the newest-first cursor key is spelled once', () => {
  it('writes the negated epoch key only in the one helper', () => {
    const dir = join(process.cwd(), 'src/db/repository');
    const files = readdirSync(dir).filter((name) => name.endsWith('.ts'));
    // Precondition: the sweep found the repository it reads.
    expect(files.length).toBeGreaterThan(20);

    const spelling = files.filter((name) =>
      readFileSync(join(dir, name), 'utf8').includes('-extract(epoch from'),
    );

    expect(spelling).toEqual(['predicates.ts']);
  });
});

// A page that calls the raw resolvers hand-builds its cursor and errors on a stale one, where readNumberedPage and readCursorPage (src/lib/numbered-page.ts) land on page 1.
describe('a page reads its list through the numbered-page helpers', () => {
  const PAGE_FILE = /^src\/app\/.*(?:^|[/-])page\.tsx$/;
  const RAW_RESOLVER = /\b(?:resolvePage|resolveNumberedPage)\b/;

  it('never calls resolvePage or resolveNumberedPage itself', () => {
    const files = inject('repoFiles').filter((file) => PAGE_FILE.test(file));
    // Preconditions: the scan found the pages, and the pattern matches a call it should refuse.
    expect(files.length).toBeGreaterThan(20);
    expect(files).toContain('src/app/(shell)/curator/group-page.tsx');
    expect('await resolvePage(args, fetch)').toMatch(RAW_RESOLVER);

    expect(files.filter((file) => RAW_RESOLVER.test(readFileSync(file, 'utf8')))).toEqual([]);
  });
});

// A search finds as many rows as its words match: a page that sizes the read itself drops every match past that size, and one that does not count them cannot say how many there are.
describe('a page reads a search through readNumberedPage', () => {
  const APP_FILE = /^src\/app\/.*\.tsx?$/;
  const MODULE_IMPORT = /import\s*\{([^}]*)\}\s*from\s*'@\/modules\/[\w-]+'/g;
  const HELPER = /\breadNumberedPage\b/;
  // A page request written out by hand: the size it names is the page's own, not the helper's.
  const HAND_BUILT_REQUEST = /\binverted\s*:/;

  const searchesCalled = (text: string): string[] =>
    [...text.matchAll(MODULE_IMPORT)]
      .flatMap(([, names]) => names.split(','))
      .map((name) => name.replace(/^\s*type\s+/, '').trim())
      .filter((name) => /^search[A-Z]\w*$/.test(name))
      .filter((name) => new RegExp(String.raw`\b${name}\s*\(`).test(text));

  it('counts and pages every search a page calls, and hands it no request it sized itself', () => {
    const searching = inject('repoFiles')
      .filter((file) => APP_FILE.test(file))
      .filter((file) => searchesCalled(readFileSync(file, 'utf8')).length > 0);
    // Preconditions: the scan finds the help search's read, and the patterns match what they should refuse.
    expect(searching.some((file) => file.startsWith('src/app/(public)/help/search/'))).toBe(true);
    expect(
      searchesCalled("import { searchHelp } from '@/modules/help';\nsearchHelp(s, q, p)"),
    ).toEqual(['searchHelp']);
    expect('searchHelp(session, query, { limit: 200, inverted: false })').toMatch(
      HAND_BUILT_REQUEST,
    );

    const unpaged = searching.filter((file) => {
      const text = readFileSync(file, 'utf8');
      return !HELPER.test(text) || HAND_BUILT_REQUEST.test(text);
    });

    expect(unpaged).toEqual([]);
  });
});

// A page that sizes a read itself lists that many rows with no pager, and a row past the size never shows.
describe('a page hands a service read no fixed size', () => {
  // A page request sized by a number, a `*_LIMIT` constant or the largest page, rather than by the numbered-page helpers.
  const FIXED_LIMIT =
    /\b(?:limit\s*:\s*(?:\d+|[A-Z][A-Z0-9_]*_LIMIT\b)|first\s*:\s*(?:\d+|MAX_PAGE_SIZE\b))/g;
  const MODULE_READ = /from\s*'@\/modules\/[\w-]+'/;

  // Each reads a short list that the page draws whole, and has no pager by design.
  const EXEMPT: Record<string, string> = {
    'src/app/(public)/help/glossary/page.tsx':
      'The glossary is one alphabetical list, read whole so a reader can scan it or find a term in the page.',
    'src/lib/help-glossary.ts':
      'The same glossary, read whole so the help pages can mark every term their text uses.',
    'src/app/(public)/help/page.tsx':
      'The help front page draws every guide and FAQ answer at once; the help centre holds a few dozen pages.',
    'src/app/(shell)/help/staff/page.tsx':
      'The staff help index draws every staff guide and FAQ answer at once; there are a few dozen.',
    'src/app/(shell)/keepers/support/reads.ts':
      'The assignee picker reads every keeper and curator at once, up to 200 of each, until it searches as a keeper types.',
    'src/app/(shell)/curator/group-readers.ts':
      'A vocabulary page draws every group of its kind at once; groups are few, and one page of the largest size holds them.',
  };

  const fixedLimitsIn = (file: string): string[] => {
    const text = readSource(file);
    return [...text.matchAll(FIXED_LIMIT)].map(
      (match) => `${file}:${lineAt(text, match.index)} (${match[0]})`,
    );
  };

  // The pages, the files beside them, and the shared helpers that read a module for them.
  const scanned = () => [
    ...sourceFiles({ under: 'src/app/' }),
    ...sourceFiles({ under: 'src/lib/' }).filter((file) => MODULE_READ.test(readSource(file))),
  ];

  it('reads through readNumberedPage or readCursorPage, bar the recorded exemptions', () => {
    const files = scanned();
    // Preconditions: the scan found the pages and the helpers that read for them, and the pattern matches what it should refuse.
    expect(files.filter((file) => /(?:^|\/)page\.tsx$/.test(file)).length).toBeGreaterThan(20);
    expect(files).toContain('src/app/(public)/help/search/page.tsx');
    expect(files).toContain('src/lib/help-glossary.ts');
    expect('read({ limit: HELP_PAGE_LIMIT, inverted: false })').toMatch(FIXED_LIMIT);
    expect('read({ limit: 200, inverted: false })').toMatch(FIXED_LIMIT);
    expect('resolvePage({ first: 50 }, read)').toMatch(FIXED_LIMIT);
    expect('resolvePage({ first: MAX_PAGE_SIZE }, read)').toMatch(FIXED_LIMIT);

    const caught = files.filter((file) => !(file in EXEMPT)).flatMap(fixedLimitsIn);

    expect(
      caught,
      'Read the list through readNumberedPage or readCursorPage (src/lib/numbered-page.ts) and draw a Pager; or, if the list is short and drawn whole by design, add the file to EXEMPT with its reason',
    ).toEqual([]);
  });

  it('records an exemption only for a file that still sizes a read', () => {
    const stale = Object.keys(EXEMPT).filter((file) => fixedLimitsIn(file).length === 0);

    expect(stale, 'Remove the exemption: the file no longer passes a fixed size').toEqual([]);
  });
});
