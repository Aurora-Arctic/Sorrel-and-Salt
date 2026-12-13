import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { stepScript } from './step-script';
import type { DeployTarget as Target } from './types';

// migrate.yml picks the address it migrates and deploy.yml the address it serves; they must name the
// same database, or one is migrated and another served. Neon's connection pooler refuses the startup
// options a migration sets (src/db/connection-url.ts), so the migration connects past it.

const HOST = 'ep-testwort-a1b2c3.us-east-2.aws.neon.tech';
const POOLER_HOST = 'ep-testwort-a1b2c3-pooler.us-east-2.aws.neon.tech';
const PREVIEW_POOLED = `postgresql://testwort_owner:np_Pooled9@${POOLER_HOST}/neondb?sslmode=require`;
const PREVIEW_DIRECT = `postgresql://testwort_owner:np_Pooled9@${HOST}/neondb?sslmode=require`;
const STAGING =
  'postgresql://staging_owner:np_Staging7@ep-staging-d4e5f6.us-east-2.aws.neon.tech/neondb';
const PRODUCTION = 'postgresql://main_owner:np_Main5@ep-main-g7h8i9.us-east-2.aws.neon.tech/neondb';

/** What `vercel pull` writes for a hotfix preview: the Sensitive DATABASE_URL empty, the Neon integration's addresses present. */
const HOTFIX_PULL: Record<string, string> = {
  DATABASE_URL: '',
  BETTER_AUTH_SECRET: '',
  ADMIN_BOOTSTRAP_EMAIL: 'keeper@example.test',
  POSTGRES_URL: PREVIEW_POOLED,
  POSTGRES_URL_NON_POOLING: PREVIEW_DIRECT,
  POSTGRES_PRISMA_URL: `${PREVIEW_POOLED}&pgbouncer=true`,
};

const HOTFIX: Target = { environment: 'preview', branch: 'hotfix/testwort-fix' };
const STAGING_TARGET: Target = { environment: 'preview', branch: 'staging' };
const PRODUCTION_TARGET: Target = { environment: 'production', branch: 'main' };

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'database-url-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const envFileText = (pull: Record<string, string>) =>
  Object.entries(pull)
    .map(([key, value]) => `${key}="${value}"`)
    .join('\n') + '\n';

/** The value a dotenv-style file gives `key`, quotes removed; undefined when the file has no line for it. */
function valueIn(text: string, key: string): string | undefined {
  const line = text
    .split('\n')
    .reverse()
    .find((candidate) => candidate.startsWith(`${key}=`));
  return line?.slice(key.length + 1).replace(/^"(.*)"$/, '$1');
}

/** The log lines a person reads: GitHub consumes `::add-mask::` commands rather than printing them. */
const readableLog = (log: string) =>
  log
    .split('\n')
    .filter((line) => !line.startsWith('::add-mask::'))
    .join('\n');

function runStep(script: string, env: Record<string, string>) {
  writeFileSync(join(dir, 'step.sh'), script);
  // `bash -e`, as GitHub runs a `run:` step.
  const result = spawnSync('bash', ['-e', join(dir, 'step.sh')], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  return { status: result.status, log: readableLog(result.stdout + result.stderr) };
}

const SECRETS = {
  DATABASE_URL_PRODUCTION: PRODUCTION,
  DATABASE_URL_STAGING: STAGING,
  BETTER_AUTH_SECRET: 'test-auth-secret',
};

/** migrate.yml's "Resolve DATABASE_URL" step: the address it migrates, as GITHUB_ENV and the probe's file carry it. */
function migrateResolves(target: Target, pull: Record<string, string> = HOTFIX_PULL) {
  const envFile = join(dir, `.env.${target.environment}.local`);
  writeFileSync(envFile, envFileText(pull));
  writeFileSync(join(dir, 'github-env'), '');
  const run = runStep(stepScript('migrate.yml', 'Resolve DATABASE_URL'), {
    ...SECRETS,
    ENVIRONMENT: target.environment,
    GIT_BRANCH: target.branch,
    ENV_FILE: envFile,
    RESOLVED_ENV_FILE: join(dir, 'resolved.env'),
    GITHUB_ENV: join(dir, 'github-env'),
  });
  const probeFile = run.status === 0 ? readFileSync(join(dir, 'resolved.env'), 'utf8') : '';
  return {
    ...run,
    url: valueIn(readFileSync(join(dir, 'github-env'), 'utf8'), 'DATABASE_URL'),
    probeUrl: valueIn(probeFile, 'DATABASE_URL'),
  };
}

/** deploy.yml's override step: the DATABASE_URL it leaves in the pulled file `vercel build` reads. */
function deployServes(target: Target, pull: Record<string, string> = HOTFIX_PULL) {
  const envFile = join(dir, `.env.${target.environment}.local`);
  writeFileSync(envFile, envFileText(pull));
  const run = runStep(stepScript('deploy.yml', 'Override what the pull could not read'), {
    ...SECRETS,
    ENVIRONMENT: target.environment,
    GIT_BRANCH: target.branch,
    ENV_FILE: envFile,
  });
  return { ...run, url: valueIn(readFileSync(envFile, 'utf8'), 'DATABASE_URL') };
}

/** One Neon database: its role, its database name, and its endpoint with the pooler suffix taken off. */
function database(url: string | undefined) {
  const parsed = new URL(url ?? 'postgresql://unset@unset/unset');
  return {
    user: parsed.username,
    name: parsed.pathname,
    endpoint: parsed.hostname.replace(/-pooler(?=\.)/, ''),
  };
}

describe('the address a hotfix preview migrates', () => {
  it('skips the connection pooler when the pull offers a pooled address', () => {
    // Precondition: the pull's own address goes through the pooler.
    expect(new URL(HOTFIX_PULL.POSTGRES_URL!).hostname).toContain('-pooler');

    const run = migrateResolves(HOTFIX);

    expect(run.status).toBe(0);
    expect(run.url).toBe(PREVIEW_DIRECT);
    expect(new URL(run.url!).hostname).not.toContain('-pooler');
    // The probe checks the address that migrates.
    expect(run.probeUrl).toBe(run.url);
  });

  it('fails by name when the pull carries no address past the pooler', () => {
    const { POSTGRES_URL_NON_POOLING: _direct, ...pooledOnly } = HOTFIX_PULL;
    // Precondition: a pooled address is still there to fall back to.
    expect(pooledOnly.POSTGRES_URL).toBe(PREVIEW_POOLED);

    const run = migrateResolves(HOTFIX, pooledOnly);

    expect(run.status).not.toBe(0);
    expect(run.url).toBeUndefined();
    expect(run.log).toContain('POSTGRES_URL_NON_POOLING');
  });
});

describe('the address a hotfix preview serves', () => {
  it('is the pulled pooled address, written over the empty DATABASE_URL', () => {
    // Precondition: the pull could not read the Sensitive DATABASE_URL.
    expect(HOTFIX_PULL.DATABASE_URL).toBe('');

    const run = deployServes(HOTFIX);

    expect(run.status).toBe(0);
    expect(run.url).toBe(PREVIEW_POOLED);
  });

  it('is the database the migrate job migrated', () => {
    const migrated = migrateResolves(HOTFIX);
    const served = deployServes(HOTFIX);

    // Preconditions: both steps resolved an address.
    expect(migrated.url).toBeTruthy();
    expect(served.url).toBeTruthy();
    expect(database(served.url)).toEqual(database(migrated.url));
  });
});

describe('staging and production', () => {
  it.each([
    ['staging', STAGING_TARGET, STAGING],
    ['production', PRODUCTION_TARGET, PRODUCTION],
  ])(
    '%s migrates and serves its named secret, whatever the pull carries',
    (_label, target, secret) => {
      // Precondition: the pull carries Neon addresses the target must not take.
      expect(HOTFIX_PULL.POSTGRES_URL_NON_POOLING).not.toBe(secret);

      expect(migrateResolves(target).url).toBe(secret);
      expect(deployServes(target).url).toBe(secret);
    },
  );
});

describe('the log', () => {
  it.each([
    ['a hotfix preview', HOTFIX],
    ['staging', STAGING_TARGET],
    ['production', PRODUCTION_TARGET],
  ])('names no address for %s', (_label, target) => {
    const migrated = migrateResolves(target);
    const served = deployServes(target);
    // Precondition: both steps ran and said what they did.
    expect(migrated.log).toContain('Resolved DATABASE_URL from');
    expect(served.log).toContain('DATABASE_URL');

    for (const url of [PREVIEW_POOLED, PREVIEW_DIRECT, STAGING, PRODUCTION]) {
      const { password, hostname } = new URL(url);
      for (const log of [migrated.log, served.log]) {
        expect(log).not.toContain(url);
        expect(log).not.toContain(password);
        expect(log).not.toContain(hostname);
      }
    }
  });
});

// Neon's API as the stub answers it: the endpoint named in the address belongs to one branch. A
// request for any other endpoint or branch is refused, as Neon refuses an unknown id.
const STUB_NEON = `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$STUB_CALLS"
if [ -n "$STUB_FAILS" ]; then
  [[ " $* " == *" --fail-with-body "* ]] && printf '{"message":"neon is down"}'
  exit 22
fi
case "$*" in
  *"/projects/$STUB_PROJECT/endpoints/$STUB_ENDPOINT"*)
    printf '{"endpoint":{"id":"%s","branch_id":"br-stub"}}' "$STUB_ENDPOINT" ;;
  *"/projects/$STUB_PROJECT/branches/br-stub"*)
    printf '{"branch":{"id":"br-stub","name":"%s","default":%s}}' "$STUB_BRANCH" "$STUB_DEFAULT" ;;
  *)
    [[ " $* " == *" --fail-with-body "* ]] && printf '{"message":"not found"}'
    exit 22 ;;
esac
`;

/** migrate.yml's check that a hotfix preview's database is not one of the permanent Neon branches. */
function checkHotfixDatabase(
  target: Target,
  neon: { branch: string; isDefault?: boolean; fails?: boolean; secrets?: boolean },
) {
  writeFileSync(join(dir, 'curl'), STUB_NEON);
  chmodSync(join(dir, 'curl'), 0o755);
  writeFileSync(join(dir, 'calls'), '');
  const withSecrets = neon.secrets ?? true;
  const run = runStep(stepScript('migrate.yml', 'hotfix-database'), {
    PATH: `${dir}:${process.env.PATH}`,
    ENVIRONMENT: target.environment,
    GIT_BRANCH: target.branch,
    DATABASE_URL: PREVIEW_DIRECT,
    NEON_API_KEY: withSecrets ? 'test-key' : '',
    NEON_PROJECT_ID: withSecrets ? 'test-project' : '',
    STUB_CALLS: join(dir, 'calls'),
    STUB_PROJECT: 'test-project',
    STUB_ENDPOINT: 'ep-testwort-a1b2c3',
    STUB_BRANCH: neon.branch,
    STUB_DEFAULT: String(neon.isDefault ?? false),
    STUB_FAILS: neon.fails ? '1' : '',
  });
  const calls = readFileSync(join(dir, 'calls'), 'utf8').split('\n').filter(Boolean);
  return { ...run, calls };
}

describe('the check on a hotfix preview database', () => {
  it('passes a hotfix branch of its own, naming it', () => {
    const run = checkHotfixDatabase(HOTFIX, { branch: 'preview/hotfix/testwort-fix' });

    expect(run.status).toBe(0);
    // Precondition: it asked Neon rather than passing unasked.
    expect(run.calls.length).toBeGreaterThan(0);
    expect(run.log).toContain('preview/hotfix/testwort-fix');
  });

  it.each([
    ['main, the default branch production runs on', { branch: 'main', isDefault: true }],
    ['staging', { branch: 'staging' }],
    ['a renamed default branch', { branch: 'production', isDefault: true }],
  ])('refuses %s', (_label, neon) => {
    const run = checkHotfixDatabase(HOTFIX, neon);

    // Precondition: the refusal came from Neon's answer, not from a failed lookup.
    expect(run.calls.some((call) => call.includes('/branches/br-stub'))).toBe(true);
    expect(run.status).not.toBe(0);
    expect(run.log).toContain(neon.branch);
  });

  it('refuses when Neon cannot be asked', () => {
    const run = checkHotfixDatabase(HOTFIX, { branch: 'preview/hotfix/testwort-fix', fails: true });

    expect(run.calls.length).toBeGreaterThan(0);
    expect(run.status).not.toBe(0);
  });

  it('refuses when the Neon secrets are missing', () => {
    const run = checkHotfixDatabase(HOTFIX, {
      branch: 'preview/hotfix/testwort-fix',
      secrets: false,
    });

    expect(run.status).not.toBe(0);
    expect(run.log).toContain('NEON_API_KEY');
  });

  it.each([
    ['staging', STAGING_TARGET],
    ['production', PRODUCTION_TARGET],
  ])('leaves %s alone, asking Neon nothing', (_label, target) => {
    // Precondition: the stub would refuse this database, so passing means the check did not run.
    const run = checkHotfixDatabase(target, { branch: 'main', isDefault: true });

    expect(run.status).toBe(0);
    expect(run.calls).toEqual([]);
  });

  it('names no address in its log', () => {
    const passed = checkHotfixDatabase(HOTFIX, { branch: 'preview/hotfix/testwort-fix' });
    const refused = checkHotfixDatabase(HOTFIX, { branch: 'main', isDefault: true });
    // Precondition: both runs printed something to search.
    expect(passed.log).toContain('preview/hotfix/testwort-fix');
    expect(refused.log).toContain('main');

    const { password, hostname } = new URL(PREVIEW_DIRECT);
    for (const log of [passed.log, refused.log]) {
      expect(log).not.toContain(password);
      expect(log).not.toContain(hostname);
      expect(log).not.toContain('ep-testwort-a1b2c3');
    }
  });
});
