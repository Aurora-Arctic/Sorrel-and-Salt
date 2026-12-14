import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { fromRoot } from '../../support/paths';
import { stepScript as workflowStep } from './step-script';
import type { NeonStub } from './types';

const SHA = 'abc1234def5678';
const SNAPSHOT = 'pre-migration-abc1234';

const stepScript = (id: string) => workflowStep('migrate.yml', id);

// Answers by URL, as Neon does: a GET of the branches, snapshots or schedule
// returns its fixture; a POST or PUT returns its body, or fails with it.
const STUB_CURL = `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$STUB_CALLS"
args=" $* "
if [[ $args == *" POST "* || $args == *" PUT "* ]]; then
  if [ -n "$STUB_WRITE_FAILS" ]; then
    [[ $args == *" --fail-with-body "* ]] && printf '%s' "$STUB_WRITE_BODY"
    exit 22
  fi
  printf '%s' "$STUB_WRITE_BODY"
elif [[ $args == *"/snapshots"* ]]; then
  printf '%s' "$STUB_SNAPSHOTS"
elif [[ $args == *"/backup_schedule"* ]]; then
  printf '%s' "$STUB_SCHEDULE"
else
  printf '%s' "$STUB_BRANCHES"
fi
`;

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'migrate-snapshot-'));
  writeFileSync(join(dir, 'curl'), STUB_CURL);
  chmodSync(join(dir, 'curl'), 0o755);
  writeFileSync(join(dir, 'output'), '');
  writeFileSync(join(dir, 'calls'), '');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function runStep(id: string, stub: NeonStub) {
  writeFileSync(join(dir, 'step.sh'), stepScript(id));
  const result = spawnSync('bash', ['-e', join(dir, 'step.sh')], {
    cwd: dir,
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${dir}:${process.env.PATH}`,
      GITHUB_SHA: SHA,
      GITHUB_OUTPUT: join(dir, 'output'),
      NEON_API_KEY: 'test-key',
      NEON_PROJECT_ID: 'test-project',
      STUB_CALLS: join(dir, 'calls'),
      STUB_BRANCHES: JSON.stringify({
        branches: [
          { name: 'staging', id: 'br-staging' },
          { name: 'main', id: 'br-main' },
        ],
      }),
      STUB_SNAPSHOTS: JSON.stringify({
        snapshots: (stub.snapshots ?? []).map((name, index) => ({ name, id: `snap-${index}` })),
      }),
      STUB_SCHEDULE: JSON.stringify({ schedule: stub.schedule ?? [] }),
      STUB_WRITE_FAILS: stub.writeFails ? '1' : '',
      STUB_WRITE_BODY: stub.writeBody ?? '{}',
    },
  });
  const calls = readFileSync(join(dir, 'calls'), 'utf8').split('\n').filter(Boolean);
  const writing = (verb: string) => calls.filter((call) => ` ${call} `.includes(` ${verb} `));
  return {
    status: result.status,
    log: result.stdout + result.stderr,
    output: readFileSync(join(dir, 'output'), 'utf8'),
    posts: writing('POST'),
    puts: writing('PUT'),
  };
}

describe('the production snapshot step', () => {
  it('creates a Neon snapshot, never a branch', () => {
    const script = stepScript('snapshot');

    expect(script).toContain('/snapshot?');
    expect(script).not.toMatch(/-X POST "[^"]*\/branches"/);
    expect(script).not.toContain('parent_id');
  });

  it('snapshots main under the commit name, expiring 30 days out', () => {
    const run = runStep('snapshot', { snapshots: ['pre-migration-0000000'] });

    expect(run.status).toBe(0);
    expect(run.posts).toHaveLength(1);
    expect(run.posts[0]).toContain('/branches/br-main/snapshot?');
    expect(run.posts[0]).toContain(`name=${SNAPSHOT}`);
    const expires = /expires_at=([^&"\s]+)/.exec(run.posts[0])?.[1];
    expect(expires).toBeDefined();
    const days = (Date.parse(decodeURIComponent(expires!)) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThan(30.1);
    expect(run.output).toContain('verb=Created');
    expect(run.output).toContain(`snapshot_name=${SNAPSHOT}`);
  });

  it('keeps the snapshot an earlier attempt at the same commit created, creating none', () => {
    // The first attempt's snapshot holds the database before this commit migrated it.
    const run = runStep('snapshot', { snapshots: ['pre-migration-0000000', SNAPSHOT] });

    expect(run.status).toBe(0);
    expect(run.posts).toEqual([]);
    expect(run.output).toContain('verb=Kept');
    expect(run.output).toContain(`snapshot_name=${SNAPSHOT}`);
  });

  it("fails with Neon's error message in the log when Neon refuses the snapshot", () => {
    const run = runStep('snapshot', {
      writeFails: true,
      writeBody: '{"message":"snapshot limit exceeded"}',
    });

    expect(run.posts).toHaveLength(1);
    expect(run.status).not.toBe(0);
    expect(run.log).toContain('snapshot limit exceeded');
  });
});

describe('the production backup schedule step', () => {
  const DAILY = { frequency: 'daily', hour: 3, retention_seconds: 14 * 86_400 };

  it('sets one daily backup kept 14 days when main has no schedule', () => {
    const run = runStep('backup-schedule', {});

    expect(run.status).toBe(0);
    expect(run.puts).toHaveLength(1);
    expect(run.puts[0]).toContain('/branches/br-main/backup_schedule');
    const body = /-d '?(\{.*\})'?\s*$/.exec(run.puts[0])?.[1];
    expect(JSON.parse(body!)).toEqual({ schedule: [DAILY] });
  });

  it('replaces a different schedule', () => {
    const run = runStep('backup-schedule', {
      schedule: [{ ...DAILY, retention_seconds: 3_024_000 }],
    });

    expect(run.status).toBe(0);
    expect(run.puts).toHaveLength(1);
  });

  it('writes nothing when main already has that schedule', () => {
    const run = runStep('backup-schedule', { schedule: [DAILY] });

    expect(run.status).toBe(0);
    expect(run.puts).toEqual([]);
  });

  it("fails with Neon's error message in the log when Neon refuses the schedule", () => {
    const run = runStep('backup-schedule', {
      writeFails: true,
      writeBody: '{"message":"requires a paid plan"}',
    });

    expect(run.status).not.toBe(0);
    expect(run.log).toContain('requires a paid plan');
  });
});

describe('the prune workflow', () => {
  const workflow = parse(
    readFileSync(fromRoot('.github/workflows/neon-snapshot-prune.yml'), 'utf8'),
  ) as { jobs: Record<string, { steps: { id?: string; run?: string }[] }> };
  const script = workflow.jobs.prune.steps.find((step) => step.id === 'prune')?.run ?? '';

  function prune(names: string[]) {
    writeFileSync(join(dir, 'step.sh'), script);
    const result = spawnSync('bash', ['-e', join(dir, 'step.sh')], {
      cwd: dir,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH}`,
        NEON_API_KEY: 'k',
        NEON_PROJECT_ID: 'p',
        STUB_CALLS: join(dir, 'calls'),
        STUB_WRITE_BODY: '{}',
        STUB_BRANCHES: JSON.stringify({
          branches: names.map((name, index) => ({
            name,
            id: `br-${index}`,
            created_at: `2026-01-0${index + 1}T00:00:00Z`,
          })),
        }),
      },
    });
    const calls = readFileSync(join(dir, 'calls'), 'utf8').split('\n').filter(Boolean);
    return { status: result.status, deletes: calls.filter((c) => c.includes('-X DELETE')) };
  }

  it('deletes the old snapshot-* branches and nothing else', () => {
    const run = prune(['main', 'staging', 'snapshot-aaaaaaa', 'hotfix-pr-7', 'snapshot-bbbbbbb']);

    expect(run.status).toBe(0);
    expect(run.deletes).toHaveLength(2);
    expect(run.deletes.join('\n')).toContain('/branches/br-2');
    expect(run.deletes.join('\n')).toContain('/branches/br-4');
  });

  it('deletes nothing when no branch is a snapshot-* branch', () => {
    const run = prune(['main', 'staging', 'pre-migration-abc1234']);

    expect(run.status).toBe(0);
    expect(run.deletes).toEqual([]);
  });
});

const STUB_NPM = `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$STUB_CALLS"
calls=$(wc -l < "$STUB_CALLS")
if [ "$calls" -le "$STUB_FAILURES" ]; then
  echo "migration attempt $calls failed"
  exit 1
fi
echo "migrations applied"
`;

const STUB_SLEEP = `#!/usr/bin/env bash
printf '%s\\n' "$1" >> "$STUB_SLEEPS"
`;

function runMigrateStep(failures: number) {
  const migrateDir = mkdtempSync(join(tmpdir(), 'migrate-retry-'));
  try {
    for (const [name, body] of [
      ['npm', STUB_NPM],
      ['sleep', STUB_SLEEP],
    ]) {
      writeFileSync(join(migrateDir, name), body);
      chmodSync(join(migrateDir, name), 0o755);
    }
    writeFileSync(join(migrateDir, 'step.sh'), stepScript('migrate'));
    writeFileSync(join(migrateDir, 'calls'), '');
    writeFileSync(join(migrateDir, 'sleeps'), '');
    // `bash -e`, as GitHub runs a `run:` step.
    const result = spawnSync('bash', ['-e', join(migrateDir, 'step.sh')], {
      cwd: migrateDir,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${migrateDir}:${process.env.PATH}`,
        STUB_CALLS: join(migrateDir, 'calls'),
        STUB_SLEEPS: join(migrateDir, 'sleeps'),
        STUB_FAILURES: String(failures),
      },
    });
    const lines = (file: string) =>
      readFileSync(join(migrateDir, file), 'utf8').split('\n').filter(Boolean);
    return {
      status: result.status,
      attempts: lines('calls'),
      sleeps: lines('sleeps').map(Number),
      log: readFileSync(join(migrateDir, 'migrate.log'), 'utf8'),
    };
  } finally {
    rmSync(migrateDir, { recursive: true, force: true });
  }
}

describe('the migrate step', () => {
  it('migrates once when the first attempt succeeds', () => {
    const run = runMigrateStep(0);

    expect(run.status).toBe(0);
    expect(run.attempts).toEqual(['run db:migrate']);
    expect(run.sleeps).toEqual([]);
  });

  it('retries a failed attempt after a growing wait and succeeds when a later attempt does', () => {
    const run = runMigrateStep(2);

    expect(run.status).toBe(0);
    expect(run.attempts).toHaveLength(3);
    expect(run.sleeps).toHaveLength(2);
    expect(run.sleeps[1]).toBeGreaterThan(run.sleeps[0]);
    expect(run.log).toContain('migration attempt 1 failed');
    expect(run.log).toContain('migrations applied');
  });

  it('fails the step once every attempt has failed, with no wait after the last', () => {
    const run = runMigrateStep(99);

    expect(run.status).not.toBe(0);
    expect(run.attempts).toHaveLength(3);
    expect(run.sleeps).toHaveLength(2);
  });
});
