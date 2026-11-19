import { execFile } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertLocalDropTarget, DropRefused } from '@/db/seed/reset';
import { fromRoot } from '../support/paths';

// `.invalid` (RFC 2606) never resolves, so a run that skipped the refusal fails at the lookup rather than reaching a server.
const REMOTE =
  'postgresql://seed:not-a-password@ep-sorrel-prod.eu-central-1.aws.neon.invalid/neondb';

const LOCAL = [
  ['localhost', 'postgres://sorrel:sorrel@localhost:5432/sorrel'],
  ['127.0.0.1', 'postgres://sorrel:sorrel@127.0.0.1:5432/sorrel'],
  ['::1', 'postgres://sorrel:sorrel@[::1]:5432/sorrel'],
  ['the compose service', 'postgres://sorrel:sorrel@postgres:5432/sorrel'],
];

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('assertLocalDropTarget', () => {
  it.each(['development', 'test', ''])('refuses a remote host with NODE_ENV=%j', (nodeEnv) => {
    vi.stubEnv('NODE_ENV', nodeEnv);

    expect(() => assertLocalDropTarget(REMOTE)).toThrow(DropRefused);
  });

  it('refuses a remote host that only looks local in its user or path', () => {
    expect(() =>
      assertLocalDropTarget('postgres://localhost:pw@db.sorrel-staging.invalid:5432/localhost'),
    ).toThrow(DropRefused);
  });

  it.each(LOCAL)('lets a drop of %s through', (_name, url) => {
    expect(() => assertLocalDropTarget(url)).not.toThrow();
  });
});

type Run = { code: number | null; output: string };

function runDrop(env: Record<string, string>): Promise<Run> {
  return new Promise((resolve) => {
    execFile(
      fromRoot('node_modules/.bin/tsx'),
      ['scripts/db-seed.ts', 'drop'],
      { cwd: fromRoot(), env: { ...process.env, ...env }, timeout: 60_000, encoding: 'utf8' },
      (error, stdout, stderr) => {
        const failed = error as (Error & { code?: number }) | null;
        resolve({
          code: failed ? (typeof failed.code === 'number' ? failed.code : null) : 0,
          output: `${stdout}\n${stderr}`,
        });
      },
    );
  });
}

describe('npm run db:drop', () => {
  it.each(['development', ''])(
    'refuses a remote DATABASE_URL with NODE_ENV=%j before it connects',
    async (nodeEnv) => {
      const run = await runDrop({ DATABASE_URL: REMOTE, NODE_ENV: nodeEnv });

      expect(run.code).not.toBe(0);
      expect(run.output).toMatch(/\bDropRefused\b/);
      expect(run.output).not.toMatch(/ENOTFOUND|EAI_AGAIN/);
    },
    70_000,
  );
});
