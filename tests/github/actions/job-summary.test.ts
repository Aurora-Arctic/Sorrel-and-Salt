import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';
import { parse } from 'yaml';

import { fromRoot } from '../../support/paths';
import type { Step } from '../workflows/types';

// A check whose step never ran (an earlier step refused) has no log to tail: the summary says it did
// not run, and the summary step itself succeeds, so the job's one error is the refusal that stopped it.

const action = parse(readFileSync(fromRoot('.github/actions/job-summary/action.yml'), 'utf8')) as {
  runs: { steps: Step[] };
};
const script = action.runs.steps[0]?.run ?? '';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'job-summary-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function summarise(outcome: string, log?: string) {
  const summary = join(dir, 'summary.md');
  writeFileSync(summary, '');
  const logFile = join(dir, 'check.log');
  if (log !== undefined) writeFileSync(logFile, log);
  const run = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GITHUB_STEP_SUMMARY: summary,
      OUTCOME: outcome,
      CHECK_NAME: 'Migrate (preview)',
      SUMMARY: 'Migration failed',
      DURATION: '',
      DETAILS: '',
      LOG_FILE: logFile,
    },
  });
  return { status: run.status, stderr: run.stderr, summary: readFileSync(summary, 'utf8') };
}

it('reports a skipped check as not run, without a log, and succeeds', () => {
  const result = summarise('skipped');

  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  expect(result.summary).toContain('Migrate (preview) did not run');
  expect(result.summary).not.toContain('Migration failed');
  expect(result.summary).not.toContain('```');
});

it('still tails the log of a check that failed', () => {
  const result = summarise('failure', 'Testwort migration broke\n');

  expect(result.status).toBe(0);
  expect(result.summary).toContain('Migrate (preview) failed');
  expect(result.summary).toContain('Testwort migration broke');
});

it('succeeds when a failed check left no log', () => {
  const result = summarise('failure');

  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  expect(result.summary).toContain('Migrate (preview) failed');
});
