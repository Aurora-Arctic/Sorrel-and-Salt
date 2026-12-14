import { describe, expect, it } from 'vitest';

import { loadWorkflow } from '../../support/github-workflow';
import type { Step } from '../../support/types';

const SECURITY = loadWorkflow('security.yml');
const codeql = SECURITY.jobs.codeql;
const steps: Step[] = codeql.steps ?? [];
const SAME_REPO = 'github.event.pull_request.head.repo.full_name == github.repository';

describe("the CodeQL job's PR comment", () => {
  const comment = steps.find((step) => step.uses === './.github/actions/pr-comment');
  const summary = steps.find((step) => step.run?.includes('summarize-codeql.mjs'));

  it('is written through the shared action from the summariser, after the analysis', () => {
    const analyse = steps.findIndex((step) =>
      step.uses?.startsWith('github/codeql-action/analyze'),
    );

    // Precondition: the analysis and both steps are there.
    expect(analyse).toBeGreaterThan(-1);
    expect(summary?.id).toBeTruthy();
    expect(comment).toBeDefined();
    expect(steps.indexOf(summary as Step)).toBeGreaterThan(analyse);
    expect(steps.indexOf(comment as Step)).toBeGreaterThan(steps.indexOf(summary as Step));
    expect(String(comment?.with?.summary)).toContain(`steps.${summary?.id}.outputs.summary`);
    expect(String(comment?.with?.outcome)).toContain(`steps.${summary?.id}.outputs.outcome`);
  });

  it('runs only on a pull request from this repository, and never fails the scan', () => {
    for (const step of [summary, comment]) {
      expect(String(step?.if)).toContain("github.event_name == 'pull_request'");
      expect(String(step?.if)).toContain(SAME_REPO);
      expect(step?.['continue-on-error']).toBe(true);
    }
  });

  it('reads the open alerts for the merge ref and the PR files before summarising', () => {
    const fetch = steps.find((step) => step.run?.includes('code-scanning/alerts'));
    const run = String(fetch?.run);

    // Precondition: the fetch is its own step, before the summary.
    expect(fetch).toBeDefined();
    expect(steps.indexOf(fetch as Step)).toBeLessThan(steps.indexOf(summary as Step));
    expect(run).toContain('refs/pull/');
    expect(run).toContain('state=open');
    expect(run).toContain('/files');
    expect(fetch?.env?.GH_TOKEN).toBe('${{ github.token }}');
    expect(String(fetch?.if)).toContain(SAME_REPO);
    expect(fetch?.['continue-on-error']).toBe(true);
  });

  it('has pull-requests: write on the codeql job alone', () => {
    expect(codeql.permissions?.['pull-requests']).toBe('write');
    expect(SECURITY.jobs.secrets.permissions?.['pull-requests']).toBeUndefined();
    expect(SECURITY.permissions).toEqual({});
  });
});
