import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  evaluateMap,
  evaluateValue,
  holds,
  loadWorkflow,
  runStepScript,
} from '../../support/github-workflow';
import type { Context, Step } from '../../support/types';
import type { PullAnswer, Stack } from './types';

// The `changes` job of the PR gate, evaluated as GitHub evaluates it: the step that finds the pull
// request's place in its stack is run, and the job's outputs and the filter step's inputs are read
// back from what it wrote.

const FILTERS = [
  'lint',
  'typecheck',
  'build',
  'destructive_ddl',
  'destructive_ddl_migrations_files',
  'migration_order',
  'vitest',
  'playwright',
  'stories',
  'workshop',
];
const SLOW = ['build', 'vitest', 'playwright', 'stories', 'workshop'];
const PASSING = { success: true, failure: false, cancelled: false, always: true };

const changes = loadWorkflow('pr-gate.yml').jobs.changes;
const step = (id: string) => (changes.steps ?? []).find((candidate) => candidate.id === id) as Step;
const checkout = (changes.steps ?? []).find((candidate) =>
  candidate.uses?.startsWith('actions/checkout'),
) as Step;

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pr-gate-stack-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const REPOSITORY = 'Testwort/gate';

// `gh api` for the pull request's own endpoint, applying `--jq` as gh does; any other call fails.
const GH_STUB = `#!/usr/bin/env bash
[ "\${1:-}" = api ] || { echo "gh stub: only gh api is answered, not: $*" >&2; exit 2; }
shift
endpoint=''
filter=''
while [ $# -gt 0 ]; do
  case "$1" in
    --jq | -q) filter="$2"; shift 2 ;;
    --jq=*) filter="\${1#--jq=}"; shift ;;
    -H | --header | -X | --method) shift 2 ;;
    -*) shift ;;
    *) [ -z "$endpoint" ] && endpoint="\${1#/}"; shift ;;
  esac
done
[ -n "\${GH_TOKEN:-}" ] || { echo "gh stub: no GH_TOKEN" >&2; exit 4; }
[ "$endpoint" = "repos/${REPOSITORY}/pulls/7" ] || { echo "gh stub: no answer for $endpoint" >&2; exit 1; }
[ -f "$GH_STUB_ANSWER" ] || { echo "gh stub: HTTP 502" >&2; exit 1; }
if [ -n "$filter" ]; then jq -r "$filter" "$GH_STUB_ANSWER"; else cat "$GH_STUB_ANSWER"; fi
`;

const findPlace = (stack: Stack, api: PullAnswer) => {
  const event: Context = {
    action: 'opened',
    pull_request: {
      number: 7,
      state: 'open',
      head: { sha: 'headsha' },
      ...(stack ? { stack } : { stack: null }),
    },
  };
  const base: Context = {
    github: { event, token: 'the-token', repository: REPOSITORY },
    steps: { 'stand-down': { outputs: {} } },
  };
  const answer = join(root, 'pulls-7.json');
  if (api !== 'unreachable')
    writeFileSync(answer, JSON.stringify({ number: 7, head: { sha: 'headsha' }, ...api }));
  const found = runStepScript(step('stack'), {
    context: base,
    root,
    stubs: { gh: GH_STUB },
    // A runner sets GITHUB_REPOSITORY; the step must set the rest itself, not inherit them.
    baseEnv: { GITHUB_REPOSITORY: REPOSITORY, GH_TOKEN: '', PR_NUMBER: '' },
    env: { GH_STUB_ANSWER: answer },
  });
  return { base, found };
};

const gate = (stack: Stack, api: PullAnswer = 'unreachable') => {
  const { base, found } = findPlace(stack, api);
  expect(found.status, found.log).toBe(0);
  const withStack: Context = {
    ...base,
    steps: { ...(base.steps as Context), stack: { outputs: found.outputs } },
  };
  const everyFilterMatches = Object.fromEntries(
    FILTERS.map((name) => [name, name.endsWith('_files') ? '[]' : 'true']),
  );
  const context: Context = {
    ...withStack,
    steps: { ...(withStack.steps as Context), filter: { outputs: everyFilterMatches } },
  };
  return {
    role: found.outputs.role,
    outputs: evaluateMap(changes.outputs as Record<string, unknown>, context),
    filter: evaluateMap(step('filter').with, withStack),
    checksOut: holds(checkout.if, withStack, PASSING),
    checkoutRef: evaluateValue(checkout.with?.ref, withStack),
  };
};

const stack = (position: number, size: number): Stack => ({
  position,
  size,
  base: { sha: 'stackbasesha' },
});

// The API's answer for a pull request in a stack, in the shape GitHub returns it.
const inStack = (position: number, size: number): PullAnswer => ({
  stack: { base: { ref: 'staging', sha: 'apibasesha' }, id: 4916385, number: 10, position, size },
});
const IN_NO_STACK: PullAnswer = {};

describe('the gate on a pull request outside a stack', () => {
  it.each([
    ['no stack in the payload', null],
    ['a stack with no size yet', { position: 1, size: '', base: { sha: '' } } as unknown as Stack],
  ])(
    'passes every filter result through unchanged when the API reports no stack: %s',
    (_, shape) => {
      const run = gate(shape, IN_NO_STACK);
      expect(run.role).toBe('none');
      for (const name of [...SLOW, 'lint', 'typecheck', 'destructive_ddl', 'migration_order'])
        expect(run.outputs[name], name).toBe('true');
      expect(run.outputs['stack-role']).toBe('none');
    },
  );

  it('lists the files through the API with its own token, as before', () => {
    const run = gate(null, IN_NO_STACK);
    expect(run.filter.token).toBe('the-token');
    expect(run.filter.base).toBe('');
    expect(run.checksOut).toBe(false);
  });
});

describe('the gate on the top layer of a stack', () => {
  it('runs every job the filters ask for', () => {
    const run = gate(stack(3, 3));
    expect(run.role).toBe('top');
    for (const name of SLOW) expect(run.outputs[name], name).toBe('true');
  });

  it('diffs the stack base against the checked-out head with no token', () => {
    const run = gate(stack(3, 3));
    expect(run.filter.token).toBe('');
    expect(run.filter.base).toBe('stackbasesha');
    expect(run.checksOut).toBe(true);
    expect(run.checkoutRef).toBe('headsha');
  });

  it('treats a stack of one as its top layer', () => {
    expect(gate(stack(1, 1)).role).toBe('top');
  });
});

describe('the gate on a layer below the top', () => {
  it('leaves only the format, lint and type checks to run', () => {
    const run = gate(stack(2, 3));
    expect(run.role).toBe('lower');
    for (const name of SLOW) expect(run.outputs[name], name).toBe('false');
    expect(run.outputs.lint).toBe('true');
    expect(run.outputs.typecheck).toBe('true');
  });

  it('reads the files through the API, as a layer outside a stack does', () => {
    const run = gate(stack(1, 3));
    expect(run.filter.token).toBe('the-token');
    expect(run.filter.base).toBe('');
    expect(run.checksOut).toBe(false);
  });
});

// GitHub adds a pull request to its stack after opening it, so the opening event may carry no stack.
describe('the gate on a stacked pull request whose event carries no stack', () => {
  it('takes a layer below the top from the API, and leaves the slow jobs to the top layer', () => {
    const run = gate(null, inStack(2, 3));
    expect(run.role).toBe('lower');
    for (const name of SLOW) expect(run.outputs[name], name).toBe('false');
    expect(run.outputs.lint).toBe('true');
  });

  it("takes the top layer from the API, and diffs from the API's stack base", () => {
    const { found } = findPlace(null, inStack(3, 3));
    expect(found.status, found.log).toBe(0);
    expect(found.outputs.role).toBe('top');
    expect(found.outputs['base-sha']).toBe('apibasesha');
    const run = gate(null, inStack(3, 3));
    expect(run.filter.base).toBe('apibasesha');
    expect(run.checksOut).toBe(true);
  });

  it('fails the step, deciding no role, when the API cannot be read', () => {
    const { found } = findPlace(null, 'unreachable');
    expect(found.status).not.toBe(0);
    expect(found.outputs.role).toBeUndefined();
  });

  it('fails the step, deciding no role, when the API answers with part of a stack', () => {
    const part = {
      stack: { base: { ref: 'staging', sha: 'apibasesha' }, position: 3, size: null },
    } as unknown as PullAnswer;
    const { found } = findPlace(null, part);
    expect(found.status).not.toBe(0);
    expect(found.outputs.role).toBeUndefined();
  });
});

describe('the gate on a pull request whose event carries its stack', () => {
  it('takes the role from the event, whatever the API would answer', () => {
    expect(gate(stack(2, 3), inStack(3, 3)).role).toBe('lower');
    expect(gate(stack(3, 3), inStack(2, 3)).role).toBe('top');
    expect(gate(stack(2, 3), 'unreachable').role).toBe('lower');
  });
});

describe('a run started by the pull request joining a stack', () => {
  const workflow = loadWorkflow('pr-gate.yml');
  const github = (action: string, state = 'open'): Context => ({
    github: {
      workflow: 'PR Gate',
      event: { action, pull_request: { number: 7, state, head: { sha: 'headsha' } } },
    },
  });
  const group = (action: string) => evaluateValue(workflow.concurrency?.group, github(action));
  const cancels = (action: string) =>
    evaluateValue(workflow.concurrency?.['cancel-in-progress'], github(action));

  it("joins the pull request's group and cancels the run in flight, as a push's run does", () => {
    expect(group('stacked')).toBe(group('synchronize'));
    expect(cancels('synchronize')).toBe(true);
    expect(cancels('stacked')).toBe(true);
    expect(cancels('edited')).toBe(false);
  });

  it('never stands down while the pull request is open', () => {
    const standDown = step('stand-down');
    expect(holds(standDown.if, github('closed', 'closed'), PASSING)).toBe(true);
    expect(holds(standDown.if, github('stacked'), PASSING)).toBe(false);
  });
});

describe('the aggregate checks', () => {
  it('keep the outputs the other jobs read, under the same names', () => {
    const outputs = Object.keys(changes.outputs as Record<string, unknown>);
    for (const name of ['stand-down', ...FILTERS]) expect(outputs).toContain(name);
  });
});
