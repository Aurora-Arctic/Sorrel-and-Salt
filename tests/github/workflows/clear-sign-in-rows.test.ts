import { describe, expect, it } from 'vitest';

import { loadWorkflow } from '../../support/github-workflow';
import type { Step } from '../../support/types';

// The workflow that runs the clean against the staging database copy, `preview/staging`
// (claude-docs/design-decisions/auth.md, "The sign-in secret and the data copies in staging and hotfix previews").
// The script reads its addresses and the Keeper's secrets from these variables; tests/db/clear-sign-in-rows.test.ts
// drives it through the same names.

const FILE = 'clear-sign-in-rows.yml';
const SCRIPT = 'scripts/clear-sign-in-rows.ts';

/** Every path in the parsed file whose key or text names `needle`, as `jobs.<id>.steps[<n>].env.<key>`. */
function pathsNaming(value: unknown, needle: string, at = ''): string[] {
  if (typeof value === 'string') return value.includes(needle) ? [at] : [];
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => pathsNaming(item, needle, `${at}[${index}]`));
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) => {
      const path = at ? `${at}.${key}` : key;
      const below = pathsNaming(item, needle, path);
      return key.includes(needle) && !below.includes(path) ? [path, ...below] : below;
    });
  }
  return [];
}

function cleanSteps(): { job: string; index: number; step: Step }[] {
  return Object.entries(loadWorkflow(FILE).jobs).flatMap(([job, { steps = [] }]) =>
    steps.flatMap((step, index) => (step.run?.includes(SCRIPT) ? [{ job, index, step }] : [])),
  );
}

describe(FILE, () => {
  it('runs only when someone dispatches it by hand', () => {
    expect(Object.keys(loadWorkflow(FILE).on as Record<string, unknown>)).toEqual([
      'workflow_dispatch',
    ]);
  });

  // deploy.yml's check of staging's copy starts it with a bare `gh workflow run`, handing no inputs.
  it('asks nothing of whoever starts it', () => {
    const on = loadWorkflow(FILE).on as { workflow_dispatch?: { inputs?: unknown } | null };

    expect(on).toHaveProperty('workflow_dispatch');
    expect(on.workflow_dispatch?.inputs ?? {}).toEqual({});
  });

  it('runs the clean once, against the staging secret, with the Keeper’s address and password from secrets', () => {
    const steps = cleanSteps();
    expect(steps).toHaveLength(1);

    expect(steps[0].step.env).toMatchObject({
      DATABASE_URL: '${{ secrets.DATABASE_URL_STAGING }}',
      DATABASE_URL_PRODUCTION: '${{ secrets.DATABASE_URL_PRODUCTION }}',
      TEST_KEEPER_EMAIL: '${{ secrets.TEST_KEEPER_EMAIL }}',
      TEST_KEEPER_PASSWORD: '${{ secrets.TEST_KEEPER_PASSWORD }}',
    });
    // The addresses ride in the environment, never on the command line, where `ps` shows them.
    expect(steps[0].step.run).not.toMatch(/DATABASE_URL|TEST_KEEPER/);
  });

  it('hands the clean the Keeper’s authenticator key and staging’s sign-in secret in its environment alone', () => {
    const [{ job, index, step }] = cleanSteps();

    expect(step.env).toMatchObject({
      TEST_KEEPER_TOTP_SECRET: '${{ secrets.TEST_KEEPER_TOTP_SECRET }}',
      BETTER_AUTH_SECRET: '${{ secrets.BETTER_AUTH_SECRET_PREVIEW }}',
    });
    expect(step.run).not.toMatch(/BETTER_AUTH|TOTP/);
    // Named nowhere else, so no other step can print either; production's sign-in secret is named nowhere.
    const workflow = loadWorkflow(FILE);
    expect(pathsNaming(workflow, 'secrets.TEST_KEEPER_TOTP_SECRET')).toEqual([
      `jobs.${job}.steps[${index}].env.TEST_KEEPER_TOTP_SECRET`,
    ]);
    expect(pathsNaming(workflow, 'secrets.BETTER_AUTH_SECRET_PREVIEW')).toEqual([
      `jobs.${job}.steps[${index}].env.BETTER_AUTH_SECRET`,
    ]);
    expect(pathsNaming(workflow, 'BETTER_AUTH_SECRET_PRODUCTION')).toEqual([]);
  });

  it('names the production secret only where the clean compares against it', () => {
    const [{ job, index }] = cleanSteps();

    expect(pathsNaming(loadWorkflow(FILE), 'DATABASE_URL_PRODUCTION')).toEqual([
      `jobs.${job}.steps[${index}].env.DATABASE_URL_PRODUCTION`,
    ]);
  });
});
