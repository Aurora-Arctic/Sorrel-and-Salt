import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { evaluateValue, holds, loadWorkflow, needsOf, runJob } from '../../support/github-workflow';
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

// On each staging push a side job asks whether staging's copy holds the test Keeper, which only a whole clean adds,
// and starts clear-sign-in-rows.yml when it does not. Nothing waits on it (claude-docs/ci/deploy.md, "Clearing the
// sign-in rows on the staging copy").
describe('the check of staging’s copy for the test Keeper', () => {
  const CHECK = 'scripts/find-test-keeper.ts';
  const TOKEN = 'testwort-github-token';

  /** The one job of deploy.yml that starts the clean's workflow. */
  function checkJob(): [string, Job] {
    const found = Object.entries(DEPLOY.jobs).filter(([, job]) =>
      (job.steps ?? []).some((step) => step.run?.includes('clear-sign-in-rows.yml')),
    );
    expect(found.map(([name]) => name)).toHaveLength(1);
    return found[0]!;
  }

  const push = (branch: string): Context => ({
    event_name: 'push',
    ref: `refs/heads/${branch}`,
    ref_name: branch,
    head_ref: '',
    event: {},
  });

  const RUNS: [string, Target, Context, boolean][] = [
    ['staging’s push', STAGING, push('staging'), true],
    ['production’s push', PRODUCTION, push('main'), false],
    ...PREVIEW_RUNS.slice(1).map(([label, target, github]): [string, Target, Context, boolean] => [
      label,
      target,
      { ...github, ref: 'refs/pull/7/merge' },
      false,
    ]),
  ];

  it.each(RUNS)('whether it runs for %s', (_label, target, github, runs) => {
    const [, job] = checkJob();

    expect(holds(job.if, contextFor(target, github), PASSING)).toBe(runs);
  });

  it('no job of deploy.yml waits on it', () => {
    const [name] = checkJob();

    // Precondition: the job that ships does wait on others, so `needs` is read where it is written.
    expect(needsOf(DEPLOY.jobs.deploy!)).toContain('migrate');
    expect(
      Object.entries(DEPLOY.jobs)
        .filter(([, job]) => needsOf(job).includes(name))
        .map(([other]) => other),
    ).toEqual([]);
  });

  it('may start a workflow and read the code, nothing more, and is the only job that may start one', () => {
    const [name, job] = checkJob();
    const grants = (value: Record<string, string> | undefined) => value?.actions;

    expect(job.permissions).toEqual({ contents: 'read', actions: 'write' });
    expect(grants(DEPLOY.permissions)).not.toBe('write');
    expect(
      Object.entries(DEPLOY.jobs)
        .filter(([other, { permissions }]) => other !== name && grants(permissions) === 'write')
        .map(([other]) => other),
    ).toEqual([]);
  });

  // It only reads. In the lock it could be the waiting run that cancels a waiting clean or migration, since a
  // concurrency group keeps one waiting run; a clean cancelled there is started again by the next push's check.
  it('takes no lock, while the clean it starts keeps staging’s migration lock', () => {
    const [, job] = checkJob();
    const migrate = DEPLOY.jobs.migrate!.concurrency;
    const clean = loadWorkflow('clear-sign-in-rows.yml').jobs.clear!;

    // Precondition: staging's migration and the clean both lock `migrate-staging`, so the lock is there to take.
    expect(evaluateValue(migrate?.group, contextFor(STAGING, push('staging')))).toBe(
      'migrate-staging',
    );
    expect(clean.concurrency).toEqual({ group: 'migrate-staging', 'cancel-in-progress': false });

    expect(job).not.toHaveProperty('concurrency');
  });

  it('runs after staging’s migration, so the clean it starts meets the migrated schema', () => {
    const [, job] = checkJob();

    // Precondition: the migration is a job of deploy.yml, by the name `needs` gives it.
    expect(DEPLOY.jobs).toHaveProperty('migrate');
    expect(needsOf(job)).toContain('migrate');
  });

  // A failed check means the copy may still hold production's sign-in rows, so the Deploy run shows it failed.
  it('fails the Deploy run when it fails', () => {
    const [, job] = checkJob();

    expect(job).not.toHaveProperty('continue-on-error');
  });

  it('checks staging’s copy, compared against production, for the Keeper’s address, with no password', () => {
    const [, job] = checkJob();
    const steps = (job.steps ?? []).filter((step) => step.run?.includes(CHECK));

    expect(steps).toHaveLength(1);
    expect(steps[0]!.env).toMatchObject({
      DATABASE_URL: '${{ secrets.DATABASE_URL_STAGING }}',
      DATABASE_URL_PRODUCTION: '${{ secrets.DATABASE_URL_PRODUCTION }}',
      TEST_KEEPER_EMAIL: '${{ secrets.TEST_KEEPER_EMAIL }}',
    });
    // The addresses ride in the environment, never on the command line, where `ps` shows them.
    expect(steps[0]!.run).not.toMatch(/DATABASE_URL|TEST_KEEPER/);
    expect(JSON.stringify(job)).not.toContain('TEST_KEEPER_PASSWORD');
  });

  /** Runs the check job with the check's answer stubbed: its `keeper=` output, or a failed check. */
  async function runCheck(answer: 'present' | 'missing' | 'fails') {
    const [, job] = checkJob();
    const calls = join(root, 'calls');
    writeFileSync(calls, '');
    const stubs = {
      npm: '#!/usr/bin/env bash\nexit 0\n',
      // The check answers; any other npx call is the toolchain's, and does nothing here.
      npx: `#!/usr/bin/env bash
case "$*" in
  *${CHECK}*)
    [ "$STUB_ANSWER" = fails ] && exit 1
    echo "keeper=$STUB_ANSWER" >> "$GITHUB_OUTPUT" ;;
esac
exit 0
`,
      gh: `#!/usr/bin/env bash
printf '%s|%s\\n' "$*" "$GH_TOKEN" >> "$STUB_CALLS"
`,
    };
    const context: Context = {
      ...contextFor(STAGING, { ...push('staging'), token: TOKEN }),
      secrets: { ...SECRETS, GITHUB_TOKEN: TOKEN },
      steps: {},
    };
    const run = await runJob(job, {
      context,
      root,
      stubs,
      env: { STUB_ANSWER: answer, STUB_CALLS: calls },
      uses: () => ({ outcome: 'success' }),
    });
    return { run, dispatched: readFileSync(calls, 'utf8').split('\n').filter(Boolean) };
  }

  it('starts the clean on staging, under the run’s own token, when the Keeper is missing', async () => {
    const { run, dispatched } = await runCheck('missing');

    expect(run.result, run.log).toBe('success');
    expect(dispatched).toEqual([`workflow run clear-sign-in-rows.yml --ref staging|${TOKEN}`]);
  });

  it('starts nothing when the Keeper is present', async () => {
    const { run, dispatched } = await runCheck('present');

    expect(run.result, run.log).toBe('success');
    expect(dispatched).toEqual([]);
  });

  it('starts nothing, and fails its own job, when the check fails', async () => {
    const { run, dispatched } = await runCheck('fails');

    expect(run.result).toBe('failure');
    expect(dispatched).toEqual([]);
  });
});
