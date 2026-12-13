import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { readSource, sourceFiles } from '../support/repo-scan';

// A tag or branch a `uses:` names can be moved by whoever owns the action, so a job holding
// deploy secrets would run whatever it points to next. A full commit id cannot be moved. The scan
// covers the workflows and the composite actions under `.github/`; a `./` path is the checkout's
// own commit, so it is already fixed. There is no allowlist.

const PINNED = /^[^@\s]+@[0-9a-f]{40}$/;
const PINNED_IMAGE = /^docker:\/\/[^@\s]+@sha256:[0-9a-f]{64}$/;

const yamlFiles = (dir: string): string[] =>
  sourceFiles({ under: `${dir}/`, extension: /\.ya?ml$/ });

function usesValues(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(usesValues);
  if (node === null || typeof node !== 'object') return [];
  return Object.entries(node).flatMap(([key, value]) =>
    key === 'uses' && typeof value === 'string' ? [value] : usesValues(value),
  );
}

const isUnpinned = (uses: string): boolean =>
  !uses.startsWith('./') && !PINNED.test(uses) && !PINNED_IMAGE.test(uses);

describe('a workflow or action `uses:`', () => {
  it('names a remote action by a full commit id', () => {
    const files = yamlFiles('.github/workflows').concat(yamlFiles('.github/actions'));
    // Precondition: the listing holds workflows and actions, so an empty scan cannot pass.
    expect(files.length).toBeGreaterThan(0);
    const offenders = files.flatMap((file) =>
      usesValues(parse(readSource(file)))
        .filter(isUnpinned)
        .map((uses) => `${file}: ${uses}`),
    );
    expect(offenders).toEqual([]);
  });

  it('flags a tag, a branch and a short id, and passes a commit id and a local path', () => {
    const sha = 'a'.repeat(40);
    expect(isUnpinned('actions/checkout@v7')).toBe(true);
    expect(isUnpinned('owner/repo/.github/actions/x@main')).toBe(true);
    expect(isUnpinned(`actions/checkout@${'a'.repeat(39)}`)).toBe(true);
    expect(isUnpinned('docker://alpine:3')).toBe(true);
    expect(isUnpinned(`actions/checkout@${sha}`)).toBe(false);
    expect(isUnpinned('./.github/actions/job-summary')).toBe(false);
  });
});
