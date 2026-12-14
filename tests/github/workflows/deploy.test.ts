import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { holds, loadWorkflow, runJob } from '../../support/github-workflow';
import { fromRoot } from '../../support/paths';
import type { Context, Job, Step, UsesHandler } from '../../support/types';
import { envFileText, valueIn } from './env-file';
import type { DeployTarget as Target } from './types';

// Production and the previews (staging and every hotfix) sign in under different secrets, so preview
// code or a preview database copy cannot forge a production sign-in (claude-docs/design-decisions/auth.md,
// "The sign-in secret and the data copies in staging and hotfix previews").

const PRODUCTION_SECRET = 'BETTER_AUTH_SECRET_PRODUCTION';
const PREVIEW_SECRET = 'BETTER_AUTH_SECRET_PREVIEW';

const SECRETS = {
  [PRODUCTION_SECRET]: 'testwort-production-sign-in-secret',
  [PREVIEW_SECRET]: 'testwort-preview-sign-in-secret',
  // The one shared secret the split replaces: a build that still reads it is caught by its value.
  BETTER_AUTH_SECRET: 'testwort-shared-sign-in-secret',
  DATABASE_URL_PRODUCTION: 'postgresql://main_owner:np_Main5@ep-main-g7h8i9.example.test/neondb',
  DATABASE_URL_STAGING:
    'postgresql://staging_owner:np_Staging7@ep-staging-d4e5f6.example.test/neondb',
  VERCEL_DEPLOY_TOKEN: 'test-token',
  VERCEL_ORG_ID: 'test-org',
  VERCEL_PROJECT_ID: 'test-project',
  NEON_API_KEY: 'test-key',
  NEON_PROJECT_ID: 'test-neon-project',
};

const PRODUCTION: Target = { environment: 'production', branch: 'main' };
const STAGING: Target = { environment: 'preview', branch: 'staging' };
const HOTFIX: Target = { environment: 'preview', branch: 'hotfix/testwort-fix' };

/** Each way a run can reach a preview target: staging's push, and a hotfix PR open and closing. */
const PREVIEW_RUNS: [string, Target, Context][] = [
  ['staging', STAGING, { event_name: 'push', ref_name: 'staging', head_ref: '', event: {} }],
  ...(['synchronize', 'closed'] as const).map((action): [string, Target, Context] => [
    `a hotfix PR (${action})`,
    HOTFIX,
    {
      event_name: 'pull_request',
      ref_name: '7/merge',
      head_ref: HOTFIX.branch,
      event: {
        action,
        number: 7,
        pull_request: { number: 7, merged: false, head: { ref: HOTFIX.branch } },
      },
    },
  ]),
];

const PRODUCTION_RUN: Context = { event_name: 'push', ref_name: 'main', head_ref: '', event: {} };

const DEPLOY = loadWorkflow('deploy.yml');

/** The contexts a job and its steps see on `target`: every need succeeded and named the target, every guard enabled. */
function contextFor(
  target: Target,
  github: Context,
  migrateOutputs: Record<string, string> = {},
): Context {
  const outputs = {
    environment: target.environment,
    git_branch: target.branch,
    prod_flag: target.environment === 'production' ? '--prod' : '',
    alias: '',
  };
  const needs = Object.fromEntries(
    Object.keys(DEPLOY.jobs).map((name) => [
      name,
      {
        result: 'success',
        outputs: name === 'migrate' ? { ...outputs, ...migrateOutputs } : outputs,
      },
    ]),
  );
  const steps = Object.fromEntries(
    Object.values(DEPLOY.jobs)
      .flatMap((job) => job.steps ?? [])
      .filter((step) => step.id)
      .map((step) => [
        step.id,
        { outcome: 'success', conclusion: 'success', outputs: { enabled: 'true' } },
      ]),
  );
  return { needs, steps, secrets: SECRETS, github, runner: { temp: tmpdir() }, inputs: {} };
}

const PASSING = { success: true, failure: false };

/** Every step of deploy.yml that can run on `target`, with the job-level fields every step of its job reads. */
function reachable(
  target: Target,
  github: Context,
  migrateOutputs: Record<string, string> = {},
): { job: string; text: string }[] {
  const context = contextFor(target, github, migrateOutputs);
  return Object.entries(DEPLOY.jobs).flatMap(([name, job]) => {
    if (!holds(job.if, context, PASSING)) return [];
    const { steps = [], ...jobFields } = job;
    // A called workflow handed `secrets: inherit` can read every secret, so its own text counts too.
    const called =
      job.uses?.startsWith('./') && (job as Job & { secrets?: unknown }).secrets === 'inherit'
        ? readFileSync(fromRoot(job.uses), 'utf8')
        : '';
    const shared = { job: name, text: JSON.stringify(jobFields) + called };
    return [
      shared,
      ...steps
        .filter((step) => holds(step.if, context, PASSING))
        .map((step) => ({ job: name, text: JSON.stringify(step) })),
    ];
  });
}

const names = (text: string, secret: string) => new RegExp(`\\b${secret}\\b`).test(text);

describe('which sign-in secret each target can read', () => {
  it.each(PREVIEW_RUNS)(
    'no step that can run for %s names the production secret',
    (_l, target, github) => {
      const steps = reachable(target, github);

      // Precondition: the scan reached the steps that build the preview, and they read the preview secret.
      expect(steps.some(({ text }) => text.includes('vercel pull'))).toBe(true);
      expect(steps.some(({ text }) => names(text, PREVIEW_SECRET))).toBe(true);

      expect(steps.filter(({ text }) => names(text, PRODUCTION_SECRET))).toEqual([]);
    },
  );

  it('a step that runs for production names the production secret, and none names the preview one', () => {
    const steps = reachable(PRODUCTION, PRODUCTION_RUN);

    expect(steps.some(({ text }) => text.includes('vercel pull'))).toBe(true);
    expect(steps.some(({ text }) => names(text, PRODUCTION_SECRET))).toBe(true);
    expect(steps.filter(({ text }) => names(text, PREVIEW_SECRET))).toEqual([]);
  });

  it('no workflow or action reads the one shared secret', () => {
    const files = [
      ...readdirSync(fromRoot('.github/workflows'))
        .filter((file) => /\.ya?ml$/.test(file))
        .map((file) => `.github/workflows/${file}`),
      ...readdirSync(fromRoot('.github/actions')).map((dir) => `.github/actions/${dir}/action.yml`),
    ];
    // Precondition: the scan reads deploy.yml, the file that once read it.
    expect(files).toContain('.github/workflows/deploy.yml');

    const reading = files.filter((file) =>
      /secrets\s*(?:\.\s*BETTER_AUTH_SECRET|\[\s*'BETTER_AUTH_SECRET'\s*\])(?![A-Za-z0-9_])/.test(
        readFileSync(fromRoot(file), 'utf8'),
      ),
    );
    expect(reading).toEqual([]);
  });
});

// A hotfix copy is cleared of production's sign-in rows on the deploy that made it. Staging's copy is
// cleared by hand, through clear-sign-in-rows.yml, never on a deploy; production is never cleared.
describe('which targets clear the sign-in rows on a deploy', () => {
  const CLEAN = 'scripts/clear-sign-in-rows.ts';

  // Every output migrate.yml hands its caller set to 'true', as if the run had just made a copy: a target
  // that must never clear stays clear by its own condition, not because nothing said "new".
  const SAYS_NEW = Object.fromEntries(
    Object.keys(loadWorkflow('migrate.yml').on.workflow_call?.outputs ?? {}).map((name) => [
      name,
      'true',
    ]),
  );

  const clearing = (steps: { job: string; text: string }[]) =>
    steps.filter(({ text }) => text.includes(CLEAN));

  it('a hotfix PR’s deploy can run the clean', () => {
    const [, target, github] = PREVIEW_RUNS[1]!;

    expect(clearing(reachable(target, github, SAYS_NEW))).toHaveLength(1);
  });

  it('hands the clean the Keeper’s authenticator key and the preview sign-in secret in its environment alone', () => {
    const steps = Object.values(DEPLOY.jobs)
      .flatMap((job) => job.steps ?? [])
      .filter((step) => step.run?.includes(CLEAN));
    expect(steps).toHaveLength(1);
    const [step] = steps;

    expect(step.env).toMatchObject({
      TEST_KEEPER_TOTP_SECRET: '${{ secrets.TEST_KEEPER_TOTP_SECRET }}',
      BETTER_AUTH_SECRET: `\${{ secrets.${PREVIEW_SECRET} }}`,
    });
    // On the command line `ps` would show them.
    expect(step.run).not.toMatch(/BETTER_AUTH|TOTP/);
    // The key is named on no other step, so no other step can print it.
    const naming = Object.values(DEPLOY.jobs)
      .flatMap((job) => job.steps ?? [])
      .filter((other) => JSON.stringify(other).includes('TEST_KEEPER_TOTP_SECRET'));
    expect(naming).toEqual([step]);
  });

  it.each([
    ['production', PRODUCTION, PRODUCTION_RUN],
    ['staging', PREVIEW_RUNS[0]![1], PREVIEW_RUNS[0]![2]],
  ] as const)('no step that can run for %s runs the clean', (_label, target, github) => {
    const steps = reachable(target, github, SAYS_NEW);

    // Precondition: the scan reached the steps that build the target.
    expect(steps.some(({ text }) => text.includes('vercel pull'))).toBe(true);
    expect(clearing(steps)).toEqual([]);
  });
});

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'deploy-sign-in-secret-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** The guard enabled, and every other action done; no step of the build runs one this needs. */
const actions: UsesHandler = (step) =>
  step.uses === './.github/actions/vercel-secrets-guard'
    ? { outcome: 'success', outputs: { enabled: 'true' } }
    : { outcome: 'success' };

/** A step that hands a sign-in secret from GitHub to the build. */
const handsSecret = (step: Step) =>
  /secrets\.BETTER_AUTH_SECRET/.test(JSON.stringify(step.env ?? {}));

/**
 * The BETTER_AUTH_SECRET `vercel build` reads on `target`: the pulled file after every job of deploy.yml
 * that runs on it has run its guard and each step that hands a sign-in secret to the build.
 */
async function builtSecret(target: Target, github: Context) {
  const envFile = join(root, '.vercel', `.env.${target.environment}.local`);
  mkdirSync(join(root, '.vercel'), { recursive: true });
  // What `vercel pull` writes for a Sensitive variable.
  writeFileSync(
    envFile,
    envFileText({ DATABASE_URL: '[SENSITIVE]', BETTER_AUTH_SECRET: '[SENSITIVE]' }),
  );
  const context = { ...contextFor(target, github), steps: {} };
  let handed = 0;
  for (const job of Object.values(DEPLOY.jobs)) {
    const steps = (job.steps ?? []).filter((step) => step.id === 'guard' || handsSecret(step));
    if (!steps.some(handsSecret) || !holds(job.if, context, PASSING)) continue;
    handed += 1;
    const run = await runJob({ ...job, steps } as Job, { context, root, uses: actions });
    expect(run.result, run.log).toBe('success');
  }
  return { handed, secret: valueIn(readFileSync(envFile, 'utf8'), 'BETTER_AUTH_SECRET') };
}

describe('the sign-in secret each build is given', () => {
  it('production builds with the production secret', async () => {
    const built = await builtSecret(PRODUCTION, PRODUCTION_RUN);

    // Precondition: a step handed a secret to the build, so the pulled placeholder was replaced.
    expect(built.handed).toBeGreaterThan(0);
    expect(built.secret).toBe(SECRETS[PRODUCTION_SECRET]);
  });

  it.each([PREVIEW_RUNS[0], PREVIEW_RUNS[1]])(
    '%s builds with the preview secret',
    async (_label, target, github) => {
      const built = await builtSecret(target, github);

      expect(built.handed).toBeGreaterThan(0);
      expect(built.secret).toBe(SECRETS[PREVIEW_SECRET]);
    },
  );
});
