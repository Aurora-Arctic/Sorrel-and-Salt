import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MAX_DETAILS } from '../../../.github/scripts/lib/failure-list.mjs';
import { runScript } from '../../support/github-scripts';
import type { Alert } from './types';

// The CodeQL summariser runs as its own process against a SARIF file, as the
// other summarisers do, and what it hands GitHub Actions is read back out of
// GITHUB_OUTPUT.

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'summarize-codeql-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

// CodeQL's SARIF: a result may leave its level to its rule's default configuration.
const sarif = (alerts: Alert[], ruleLevels: Record<string, string> = {}) => ({
  version: '2.1.0',
  runs: [
    {
      tool: {
        driver: {
          name: 'CodeQL',
          rules: Object.entries(ruleLevels).map(([id, level]) => ({
            id,
            defaultConfiguration: { level },
          })),
        },
      },
      results: alerts.map(({ ruleId, level, message, file, line, suppressed }) => ({
        ruleId,
        ...(level ? { level } : {}),
        message: { text: message },
        locations: [
          {
            physicalLocation: {
              artifactLocation: { uri: file },
              region: { startLine: line },
            },
          },
        ],
        ...(suppressed ? { suppressions: [{ kind: 'inSource' }] } : {}),
      })),
    },
  ],
});

const summarise = (data: unknown) => {
  const list = join(dir, 'codeql-alerts.txt');
  if (data !== undefined) writeFileSync(join(dir, 'javascript.sarif'), JSON.stringify(data));
  const result = runScript(
    'summarize-codeql.mjs',
    {
      CODEQL_SARIF: join(dir, 'javascript.sarif'),
      CODEQL_LIST: list,
    },
    dir,
  );
  return { ...result, list: () => readFileSync(list, 'utf8') };
};

const bullets = (details: string) => details.split('\n').filter((line) => line.startsWith('- '));

describe('summarize-codeql', () => {
  it('passes quietly when no alert falls on the changed lines', () => {
    const { outputs } = summarise(sarif([]));

    expect(outputs.outcome).toBe('success');
    expect(outputs.summary).toBe('No alerts on the changed lines.');
    expect(outputs.details).toBe('');
  });

  it('fails and lists each alert as file:line › rule (level) — message', () => {
    const { outputs } = summarise(
      sarif(
        [
          {
            ruleId: 'js/test-rule',
            level: 'error',
            message: 'Testwort flows into a sink.\nSecond line.',
            file: 'src/testwort.ts',
            line: 12,
          },
          {
            ruleId: 'js/other-test-rule',
            message: 'Testwort is unused.',
            file: 'src/testwort-other.ts',
            line: 3,
          },
        ],
        { 'js/other-test-rule': 'note' },
      ),
    );

    expect(outputs.outcome).toBe('failure');
    expect(outputs.summary).toBe('2 alerts on the changed lines.');
    expect(bullets(outputs.details)).toEqual([
      '- `src/testwort.ts:12` › js/test-rule (error) — Testwort flows into a sink.',
      '- `src/testwort-other.ts:3` › js/other-test-rule (note) — Testwort is unused.',
    ]);
  });

  it('counts one alert in the singular and takes warning when neither result nor rule sets a level', () => {
    const { outputs } = summarise(
      sarif([{ ruleId: 'js/test-rule', message: 'Testwort.', file: 'src/testwort.ts', line: 1 }]),
    );

    expect(outputs.summary).toBe('1 alert on the changed lines.');
    expect(bullets(outputs.details)).toEqual([
      '- `src/testwort.ts:1` › js/test-rule (warning) — Testwort.',
    ]);
  });

  it('leaves out a suppressed alert', () => {
    const { outputs } = summarise(
      sarif([
        { ruleId: 'js/test-rule', message: 'Kept.', file: 'src/testwort.ts', line: 1 },
        {
          ruleId: 'js/test-rule',
          message: 'Dismissed.',
          file: 'src/testwort.ts',
          line: 2,
          suppressed: true,
        },
      ]),
    );

    // Precondition: the kept alert was read from the same file.
    expect(bullets(outputs.details)).toHaveLength(1);
    expect(outputs.details).not.toContain('Dismissed.');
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
    const { outputs, list } = summarise(sarif(many));

    expect(outputs.summary).toBe(`${MAX_DETAILS + 2} alerts on the changed lines.`);
    expect(bullets(outputs.details)).toHaveLength(MAX_DETAILS);
    expect(outputs.details).toContain('*…and 2 more — see full output below.*');
    const lines = list().trim().split('\n');
    expect(lines).toHaveLength(MAX_DETAILS + 2);
    expect(lines[MAX_DETAILS + 1]).toBe(
      `src/testwort.ts:${MAX_DETAILS + 2}  js/test-rule (warning)  Testwort ${MAX_DETAILS + 2}.`,
    );
  });

  it('fails with a stand-in summary when CodeQL wrote no SARIF file', () => {
    const { outputs, list } = summarise(undefined);

    expect(outputs.outcome).toBe('failure');
    expect(outputs.summary).toBe('No results: CodeQL wrote no SARIF file.');
    expect(outputs.details).toBe('');
    expect(list()).toContain(join(dir, 'javascript.sarif'));
  });
});
