import { existsSync, readdirSync } from 'node:fs';
import { posix } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { fromRoot } from '../support/paths';
import { readSource } from '../support/repo-scan';
import type { RuleIndex, RuleIndexMismatch, RuleIndexSection } from './types';

// OpenCode reads no `paths:` frontmatter, so the index stands in for it. Its shape:
//   text before the first `##` is the instruction, and links or names `.claude/rules/`;
//   each `## [label](../.claude/rules/<file>.md)` opens one rule's section;
//   each `- \`<glob>\`` under it is one of that rule's globs, verbatim.

const RULES_DIR = '.claude/rules';
const INDEX = '.opencode/rule-index.md';

const HEADING = /^##\s/;
const LINKED_HEADING = /^##\s+\[[^\]]*\]\(([^)\s]+)\)\s*$/;
const BULLET = /^\s*[-*]\s/;
const GLOB_BULLET = /^\s*[-*]\s+`([^`]+)`\s*$/;
const NAMES_RULES_DIR = /\.claude\/rules\//;

function rulePathsOf(source: string): string[] {
  const frontmatter = /^---\n([\s\S]*?)\n---/.exec(source);
  if (!frontmatter) return [];
  const parsed = parse(frontmatter[1] ?? '') as { paths?: unknown } | null;
  const paths = parsed?.paths;
  return Array.isArray(paths) ? paths.map(String) : [];
}

function parseRuleIndex(source: string, indexPath: string = INDEX): RuleIndex {
  const preamble: string[] = [];
  const sections: RuleIndexSection[] = [];
  let current: RuleIndexSection | undefined;
  for (const line of source.split('\n')) {
    if (HEADING.test(line)) {
      const target = LINKED_HEADING.exec(line)?.[1];
      if (target === undefined)
        throw new Error(`${indexPath}: a section heading is not a link: ${line}`);
      const rule = posix.normalize(posix.join(posix.dirname(indexPath), target));
      if (sections.some((section) => section.rule === rule))
        throw new Error(`${indexPath}: ${rule} has two sections`);
      current = { rule, globs: [] };
      sections.push(current);
    } else if (current === undefined) {
      preamble.push(line);
    } else if (BULLET.test(line)) {
      const glob = GLOB_BULLET.exec(line)?.[1];
      if (glob === undefined)
        throw new Error(
          `${indexPath}: a bullet under ${current.rule} is not one code span: ${line}`,
        );
      current.globs.push(glob);
    }
  }
  return { preamble: preamble.join('\n'), sections };
}

const sorted = (values: string[]): string[] => [...values].sort();

function compareRuleIndex(rules: Map<string, string[]>, index: RuleIndex): RuleIndexMismatch[] {
  const mismatches: RuleIndexMismatch[] = [];
  if (!NAMES_RULES_DIR.test(index.preamble)) mismatches.push({ kind: 'no-instruction' });
  const indexed = new Map(index.sections.map((section) => [section.rule, section.globs]));
  for (const [rule, expected] of rules) {
    const globs = indexed.get(rule);
    if (globs === undefined) mismatches.push({ kind: 'missing', rule });
    else if (JSON.stringify(sorted(globs)) !== JSON.stringify(sorted(expected)))
      mismatches.push({ kind: 'globs', rule, expected: sorted(expected), indexed: sorted(globs) });
  }
  for (const rule of indexed.keys())
    if (!rules.has(rule)) mismatches.push({ kind: 'unknown', rule });
  return mismatches;
}

function repoRules(): Map<string, string[]> {
  const files = readdirSync(fromRoot(RULES_DIR)).filter((file) => file.endsWith('.md'));
  return new Map(
    files.map((file) => {
      const rule = `${RULES_DIR}/${file}`;
      return [rule, rulePathsOf(readSource(rule))];
    }),
  );
}

const INSTRUCTION = 'Read the matching file in `.claude/rules/` before the first edit in its area.';

function indexText(sections: RuleIndexSection[], preamble: string = INSTRUCTION): string {
  const body = sections.map(
    ({ rule, globs }) =>
      `## [${posix.basename(rule)}](../${rule})\n\n${globs.map((glob) => `- \`${glob}\``).join('\n')}`,
  );
  return [`# Rule index\n\n${preamble}`, ...body].join('\n\n') + '\n';
}

const ALPHA = '.claude/rules/alpha.md';
const BETA = '.claude/rules/beta.md';
const RULES = new Map([
  [ALPHA, ['src/alpha/**', 'tests/alpha/**']],
  [BETA, ['scripts/beta.ts']],
]);
const AGREEING: RuleIndexSection[] = [
  { rule: ALPHA, globs: ['src/alpha/**', 'tests/alpha/**'] },
  { rule: BETA, globs: ['scripts/beta.ts'] },
];

describe('reading a rule file and the rule index', () => {
  it("reads a rule file's paths: globs from its frontmatter", () => {
    const source = "---\npaths:\n  - 'src/alpha/**'\n  - 'tests/alpha/**'\n---\n\n# Alpha\n";
    expect(rulePathsOf(source)).toEqual(['src/alpha/**', 'tests/alpha/**']);
  });

  it('reads each section as the rule file its heading links to and the globs listed under it', () => {
    expect(parseRuleIndex(indexText(AGREEING)).sections).toEqual(AGREEING);
  });

  it('refuses a section heading that does not link to its rule file', () => {
    expect(() => parseRuleIndex('Intro\n\n## alpha\n\n- `src/alpha/**`\n')).toThrow();
  });

  it('refuses a glob bullet that is not one code span', () => {
    expect(() => parseRuleIndex(`Intro\n\n## [alpha](../${ALPHA})\n\n- src/alpha/**\n`)).toThrow();
  });

  it('refuses a rule file with two sections', () => {
    expect(() => parseRuleIndex(indexText([...AGREEING, AGREEING[0]!]))).toThrow();
  });
});

describe('comparing the rule files with the rule index', () => {
  it('finds no mismatch when every rule file and its globs are indexed, in any order', () => {
    const reordered = [
      { rule: BETA, globs: ['scripts/beta.ts'] },
      { rule: ALPHA, globs: ['tests/alpha/**', 'src/alpha/**'] },
    ];
    expect(compareRuleIndex(RULES, parseRuleIndex(indexText(reordered)))).toEqual([]);
  });

  it('reports a rule file the index leaves out', () => {
    const index = parseRuleIndex(indexText([AGREEING[0]!]));
    expect(compareRuleIndex(RULES, index)).toEqual([{ kind: 'missing', rule: BETA }]);
  });

  it('reports an indexed rule file that does not exist', () => {
    const extra = { rule: '.claude/rules/gamma.md', globs: ['src/gamma/**'] };
    const index = parseRuleIndex(indexText([...AGREEING, extra]));
    expect(compareRuleIndex(RULES, index)).toEqual([{ kind: 'unknown', rule: extra.rule }]);
  });

  it.each([
    ['added', ['src/alpha/**', 'tests/alpha/**', 'src/extra/**']],
    ['removed', ['src/alpha/**']],
    ['changed', ['src/alpha/*', 'tests/alpha/**']],
  ])('reports a glob the index has %s', (_change, globs) => {
    const index = parseRuleIndex(indexText([{ rule: ALPHA, globs }, AGREEING[1]!]));
    expect(compareRuleIndex(RULES, index)).toEqual([
      { kind: 'globs', rule: ALPHA, expected: sorted(RULES.get(ALPHA)!), indexed: sorted(globs) },
    ]);
  });

  it('reports an index whose opening instruction does not point at the rule files', () => {
    const index = parseRuleIndex(indexText(AGREEING, 'Some text.'));
    expect(compareRuleIndex(RULES, index)).toEqual([{ kind: 'no-instruction' }]);
  });
});

describe('.opencode/rule-index.md', () => {
  it('reads every rule file, each with globs', () => {
    // Precondition: an empty or unread rules directory would agree with an empty index for free.
    const rules = repoRules();
    expect(rules.get(`${RULES_DIR}/testing.md`)).toContain('tests/**');
    for (const globs of rules.values()) expect(globs.length).toBeGreaterThan(0);
  });

  it("agrees with every rule file's paths: and opens with the instruction to read the matching rule first", () => {
    expect(existsSync(fromRoot(INDEX))).toBe(true);
    expect(compareRuleIndex(repoRules(), parseRuleIndex(readSource(INDEX)))).toEqual([]);
  });
});
