import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { readSource } from '../support/repo-scan';

// `branches:` on `pull_request` matches the base, and a stack's top layer is based on a feature branch.
// The matcher handles only `*` (stops at `/`) and `**` (crosses it), the two the trigger uses.

const WORKFLOW = '.github/workflows/pr-gate.yml';

function matchesFilter(pattern: string, branch: string): boolean {
  const source = pattern
    .split('**')
    .map((part) =>
      part
        .split('*')
        .map((text) => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('[^/]*'),
    )
    .join('.*');
  return new RegExp(`^${source}$`).test(branch);
}

function pullRequestTrigger(workflow: string): { branches?: unknown; types?: unknown } {
  const parsed = parse(workflow) as {
    on?: { pull_request?: { branches?: unknown; types?: unknown } };
  };
  return parsed.on?.pull_request ?? {};
}

const pullRequestBranches = (workflow: string): unknown => pullRequestTrigger(workflow).branches;

describe('the PR gate trigger', () => {
  it("starts the gate for a stacked PR's top layer, whose base is a feature branch", () => {
    const branches = pullRequestBranches(readSource(WORKFLOW));
    // Precondition: the trigger parsed and lists patterns, so an empty list cannot pass.
    expect(Array.isArray(branches)).toBe(true);
    const patterns = branches as string[];
    expect(patterns.length).toBeGreaterThan(0);

    const bases = ['main', 'staging', 'release/1.2.3', 'feature/mb.304-x'];
    const unmatched = bases.filter(
      (base) => !patterns.some((pattern) => matchesFilter(pattern, base)),
    );
    expect(unmatched, `bases the pull_request trigger in ${WORKFLOW} does not start for`).toEqual(
      [],
    );
  });

  // GitHub adds a pull request to its stack after opening it, and only the `stacked` event carries it.
  it('starts the gate when a pull request joins a stack', () => {
    const types = pullRequestTrigger(readSource(WORKFLOW)).types;
    // Precondition: the trigger parsed and lists types, so a missing list cannot pass.
    expect(Array.isArray(types)).toBe(true);
    expect(types).toContain('opened');
    expect(types, `types the pull_request trigger in ${WORKFLOW} starts for`).toContain('stacked');
  });

  it('matches a filter the way GitHub does: `*` stops at a slash and `**` crosses it', () => {
    expect(matchesFilter('feature/**', 'feature/mb.304-x')).toBe(true);
    expect(matchesFilter('feature/**', 'feature/a/b')).toBe(true);
    expect(matchesFilter('feature/*', 'feature/a/b')).toBe(false);
    expect(matchesFilter('release/**', 'feature/mb.304-x')).toBe(false);
    expect(matchesFilter('main', 'mainline')).toBe(false);
  });
});
