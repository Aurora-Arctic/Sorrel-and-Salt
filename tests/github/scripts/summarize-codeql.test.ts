import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MAX_DETAILS } from '../../../.github/scripts/lib/failure-list.mjs';
import { runScript } from '../../support/github-scripts';
import type { Alert } from './types';

// The CodeQL summariser runs as its own process against the alert list and the PR's files, as the
// other summarisers do, and what it hands GitHub Actions is read back out of
// GITHUB_OUTPUT.

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'summarize-codeql-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

// Code scanning's alert list for the PR's merge ref, and the PR's files with their patches, as
// `gh api --paginate --slurp` writes them: an array of pages.
const apiAlert = ({ ruleId, level, message, file, line, endLine, state = 'open' }: Alert) => ({
  state,
  rule: { id: ruleId, ...(level ? { severity: level } : {}) },
  most_recent_instance: {
    message: { text: message },
    location: { path: file, start_line: line, end_line: endLine ?? line },
  },
});

// A patch that adds the given line numbers of the new file, each as its own hunk.
const patchAdding = (...lines: number[]) =>
  lines.map((line) => `@@ -${line - 1},0 +${line},1 @@\n+added line ${line}`).join('\n');

const summarise = (
  alerts: Alert[] | undefined,
  files: { filename: string; patch?: string }[] = [
    { filename: 'src/testwort.ts', patch: patchAdding(1, 2, 3, 12) },
  ],
) => {
  const list = join(dir, 'codeql-alerts.txt');
  if (alerts !== undefined) {
    writeFileSync(join(dir, 'alerts.json'), JSON.stringify([alerts.map(apiAlert)]));
  }
  writeFileSync(join(dir, 'files.json'), JSON.stringify([files]));
  const result = runScript(
    'summarize-codeql.mjs',
    {
      CODEQL_ALERTS: join(dir, 'alerts.json'),
      PR_FILES: join(dir, 'files.json'),
      CODEQL_LIST: list,
    },
    dir,
  );
  return { ...result, list: () => readFileSync(list, 'utf8') };
};

const bullets = (details: string) => details.split('\n').filter((line) => line.startsWith('- '));

describe('summarize-codeql', () => {
  it('passes quietly when no alert falls on the changed lines', () => {
    const { outputs } = summarise([]);

    expect(outputs.outcome).toBe('success');
    expect(outputs.summary).toBe('No alerts on the changed lines.');
    expect(outputs.details).toBe('');
  });

  it('fails and lists each alert as file:line › rule (level) — message', () => {
    const { outputs } = summarise([
      {
        ruleId: 'js/test-rule',
        level: 'error',
        message: 'Testwort flows into a sink.\nSecond line.',
        file: 'src/testwort.ts',
        line: 12,
      },
      {
        ruleId: 'js/other-test-rule',
        level: 'note',
        message: 'Testwort is unused.',
        file: 'src/testwort.ts',
        line: 3,
      },
    ]);

    expect(outputs.outcome).toBe('failure');
    expect(outputs.summary).toBe('2 alerts on the changed lines.');
    expect(bullets(outputs.details)).toEqual([
      '- `src/testwort.ts:12` › js/test-rule (error) — Testwort flows into a sink.',
      '- `src/testwort.ts:3` › js/other-test-rule (note) — Testwort is unused.',
    ]);
  });

  it('counts one alert in the singular and takes warning when the rule has no severity', () => {
    const { outputs } = summarise([
      { ruleId: 'js/test-rule', message: 'Testwort.', file: 'src/testwort.ts', line: 1 },
    ]);

    expect(outputs.summary).toBe('1 alert on the changed lines.');
    expect(bullets(outputs.details)).toEqual([
      '- `src/testwort.ts:1` › js/test-rule (warning) — Testwort.',
    ]);
  });

  it('leaves out an open alert on a line this PR did not change', () => {
    const { outputs } = summarise([
      { ruleId: 'js/test-rule', message: 'Kept.', file: 'src/testwort.ts', line: 2 },
      { ruleId: 'js/test-rule', message: 'Old line.', file: 'src/testwort.ts', line: 50 },
    ]);

    // Preconditions: the same file is in the PR and its other alert is listed.
    expect(bullets(outputs.details)).toHaveLength(1);
    expect(outputs.details).toContain('Kept.');
    expect(outputs.details).not.toContain('Old line.');
  });

  it('leaves out an open alert in a file this PR did not touch', () => {
    const { outputs } = summarise([
      { ruleId: 'js/test-rule', message: 'Kept.', file: 'src/testwort.ts', line: 1 },
      { ruleId: 'js/test-rule', message: 'Other file.', file: 'src/other.ts', line: 1 },
    ]);

    expect(bullets(outputs.details)).toHaveLength(1);
    expect(outputs.details).not.toContain('Other file.');
  });

  it('leaves out a dismissed alert on a changed line', () => {
    const { outputs } = summarise([
      { ruleId: 'js/test-rule', message: 'Kept.', file: 'src/testwort.ts', line: 1 },
      {
        ruleId: 'js/test-rule',
        message: 'Dismissed.',
        file: 'src/testwort.ts',
        line: 2,
        state: 'dismissed',
      },
      {
        ruleId: 'js/test-rule',
        message: 'Fixed.',
        file: 'src/testwort.ts',
        line: 3,
        state: 'fixed',
      },
    ]);

    // Precondition: the kept alert was read from the same list, on a changed line.
    expect(bullets(outputs.details)).toHaveLength(1);
    expect(outputs.details).not.toContain('Dismissed.');
    expect(outputs.details).not.toContain('Fixed.');
    expect(outputs.summary).toBe('1 alert on the changed lines.');
  });

  it('lists an alert whose lines overlap a changed line', () => {
    const { outputs } = summarise([
      {
        ruleId: 'js/test-rule',
        message: 'Spans.',
        file: 'src/testwort.ts',
        line: 10,
        endLine: 12,
      },
    ]);

    expect(outputs.summary).toBe('1 alert on the changed lines.');
  });

  it('lists every alert in a file GitHub gave no patch for', () => {
    const { outputs } = summarise(
      [{ ruleId: 'js/test-rule', message: 'Big file.', file: 'src/big.ts', line: 900 }],
      [{ filename: 'src/big.ts' }],
    );

    expect(outputs.summary).toBe('1 alert on the changed lines.');
  });

  it('caps the list in the comment, counts the rest, and writes every alert to the full list', () => {
    const many = Array.from({ length: MAX_DETAILS + 2 }, (_, index) => ({
      ruleId: 'js/test-rule',
      level: 'warning',
      message: `Testwort ${index + 1}.`,
      file: 'src/testwort.ts',
      line: index + 1,
    }));
    const { outputs, list } = summarise(many, [
      {
        filename: 'src/testwort.ts',
        patch: patchAdding(...many.map((alert) => alert.line)),
      },
    ]);

    expect(outputs.summary).toBe(`${MAX_DETAILS + 2} alerts on the changed lines.`);
    expect(bullets(outputs.details)).toHaveLength(MAX_DETAILS);
    expect(outputs.details).toContain('*…and 2 more — see full output below.*');
    const lines = list().trim().split('\n');
    expect(lines).toHaveLength(MAX_DETAILS + 2);
    expect(lines[MAX_DETAILS + 1]).toBe(
      `src/testwort.ts:${MAX_DETAILS + 2}  js/test-rule (warning)  Testwort ${MAX_DETAILS + 2}.`,
    );
  });

  it("fails with a stand-in summary when GitHub's alert list could not be read", () => {
    const { outputs, list } = summarise(undefined);

    expect(outputs.outcome).toBe('failure');
    expect(outputs.summary).toBe('No results: the code scanning alerts could not be read.');
    expect(outputs.details).toBe('');
    expect(list()).toContain(join(dir, 'alerts.json'));
  });
});
