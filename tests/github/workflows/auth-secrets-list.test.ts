import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { envFileText, valueIn } from './env-file';
import { stepScript } from './step-script';

// `vercel build` imports the auth config, and `authSecrets()` throws on a BETTER_AUTH_SECRETS entry
// with no colon, which is what `vercel pull` writes for a Sensitive variable (claude-docs/auth/config.md,
// "Rotating the secret").

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'auth-secrets-list-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function build(pull: Record<string, string>) {
  const envFile = join(dir, '.env.production.local');
  writeFileSync(envFile, envFileText(pull));
  writeFileSync(
    join(dir, 'step.sh'),
    stepScript('deploy.yml', 'Drop the sign-in secret list the pull could not read'),
  );
  const result = spawnSync('bash', ['-e', join(dir, 'step.sh')], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, ENV_FILE: envFile },
  });
  return { status: result.status, text: readFileSync(envFile, 'utf8') };
}

describe('the BETTER_AUTH_SECRETS the pull wrote', () => {
  it('is dropped when it is the placeholder, so the build does not throw on it', () => {
    const built = build({ BETTER_AUTH_SECRETS: '[SENSITIVE]', DATABASE_URL: 'kept' });

    expect(built.status).toBe(0);
    expect(valueIn(built.text, 'DATABASE_URL')).toBe('kept');
    expect(built.text).not.toContain('BETTER_AUTH_SECRETS');
  });

  it('is kept when the pull carried a real list', () => {
    const built = build({ BETTER_AUTH_SECRETS: '2:new-value,1:old-value' });

    expect(valueIn(built.text, 'BETTER_AUTH_SECRETS')).toBe('2:new-value,1:old-value');
  });
});
