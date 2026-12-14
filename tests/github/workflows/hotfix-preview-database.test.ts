import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  evaluateMap,
  evaluateValue,
  loadWorkflow,
  runJob,
  runStepScript,
  stringify,
} from '../../support/github-workflow';
import type { Context, Job, Step, UsesHandler } from '../../support/types';
import { database, envFileText, readableLog, valueIn } from './env-file';
import type { BranchCreation, Deployment, NeonBranch, DeployTarget as Target } from './types';

// A hotfix preview runs on a Neon branch the workflow makes for its PR, a child of the production
// branch that expires 7 days after the PR's last push. migrate.yml migrates its direct address,
// deploy.yml serves its pooled address and pins it in Vercel to the PR's git branch, and teardown
// takes the branch, the pin and every deployment of the PR away. Each job here runs as a runner
// runs it (tests/support/github-workflow.ts), with Neon's API (curl), the Vercel CLI (npx) and
// Neon's branch actions faked.

const NEON_KEY = 'neon-key-testwort-7Q';
const NEON_PROJECT = 'testwort-project';
const VERCEL_TOKEN = 'vercel-token-testwort-4K';
const ENDPOINT = 'ep-quiet-testwort-555';
const BRANCH_PASSWORD = 'np_Branch3';
const BRANCH_HOST = `${ENDPOINT}.us-east-2.aws.neon.tech`;
const BRANCH_POOLER_HOST = `${ENDPOINT}-pooler.us-east-2.aws.neon.tech`;
const BRANCH_DIRECT = `postgresql://neondb_owner:${BRANCH_PASSWORD}@${BRANCH_HOST}/neondb?sslmode=require`;
const BRANCH_POOLED = `postgresql://neondb_owner:${BRANCH_PASSWORD}@${BRANCH_POOLER_HOST}/neondb?sslmode=require`;
const MAIN_DIRECT =
  'postgresql://main_owner:np_Main5@ep-main-g7h8i9.us-east-2.aws.neon.tech/neondb?sslmode=require';
const MAIN_POOLED =
  'postgresql://main_owner:np_Main5@ep-main-g7h8i9-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require';
const STAGING =
  'postgresql://staging_owner:np_Staging7@ep-staging-d4e5f6.us-east-2.aws.neon.tech/neondb';
const PRODUCTION = 'postgresql://main_owner:np_Main5@ep-main-g7h8i9.us-east-2.aws.neon.tech/neondb';

const DAY = 24 * 60 * 60 * 1000;

/** What `vercel pull` writes for a preview: DATABASE_URL empty, and the Neon integration's addresses naming main. */
const PULL: Record<string, string> = {
  DATABASE_URL: '',
  BETTER_AUTH_SECRET: '',
  POSTGRES_URL: MAIN_POOLED,
  POSTGRES_URL_NON_POOLING: MAIN_DIRECT,
};

const SECRETS: Record<string, string> = {
  DATABASE_URL_PRODUCTION: PRODUCTION,
  DATABASE_URL_STAGING: STAGING,
  BETTER_AUTH_SECRET: 'test-auth-secret',
  NEON_API_KEY: NEON_KEY,
  NEON_PROJECT_ID: NEON_PROJECT,
  VERCEL_DEPLOY_TOKEN: VERCEL_TOKEN,
  VERCEL_ORG_ID: 'team_testwort',
  VERCEL_PROJECT_ID: 'prj_testwort',
  TEST_KEEPER_EMAIL: 'keeper@testwort.example',
  TEST_KEEPER_PASSWORD: 'keeper-pass-testwort-9Z',
};

const HOTFIX: Target = { environment: 'preview', branch: 'hotfix/testwort-fix' };
const OTHER_HOTFIX: Target = { environment: 'preview', branch: 'hotfix/testwort-other' };
const STAGING_TARGET: Target = { environment: 'preview', branch: 'staging' };
const PRODUCTION_TARGET: Target = { environment: 'production', branch: 'main' };
const PR = 42;
const OTHER_PR = 43;

/** The Neon branches every project here has: production on the default branch, and staging. */
const PERMANENT: NeonBranch[] = [
  { id: 'br-main-0', name: 'main', default: true },
  { id: 'br-staging-1', name: 'staging', default: false, parent_id: 'br-main-0' },
];

// Neon's API as the stub answers it: the branch list from the fake Neon's file, a DELETE taking its
// branch out of that file, and a plain answer to a PATCH. Anything else is refused, as Neon refuses an
// unknown path.
const STUB_CURL = `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$STUB_CURL_CALLS"
case " $* " in
  *" DELETE "*|*"=DELETE "*)
    id=$(grep -oE '/branches/[^/[:space:]"?]+' <<< "$*" | head -n 1)
    id=\${id#/branches/}
    jq --arg id "$id" '.branches |= map(select(.id != $id))' "$STUB_NEON" > "$STUB_NEON.tmp"
    mv "$STUB_NEON.tmp" "$STUB_NEON"
    printf '{"branch":{}}' ;;
  *" PATCH "*|*"=PATCH "*)
    printf '{"branch":{}}' ;;
  *"/projects/$STUB_PROJECT/branches"*)
    cat "$STUB_NEON" ;;
  *)
    [[ " $* " == *" --fail-with-body "* ]] && printf '{"message":"not found"}'
    exit 22 ;;
esac
`;

// The Vercel CLI as the stub answers it. Each call's argv is a JSON line; \`env add\` keeps its stdin
// apart; \`deploy\` prints a URL; \`list\` answers from the fake project's deployments, filtered by every
// \`--meta\`, two to a page, with \`pagination.next\` the start of the next page.
const STUB_NPX = `#!/usr/bin/env node
const fs = require('node:fs');
const argv = process.argv.slice(2);
fs.appendFileSync(process.env.STUB_NPX_CALLS, JSON.stringify(argv) + '\\n');
const at = argv.indexOf('vercel');
const args = at < 0 ? argv : argv.slice(at + 1);
const flag = (name) => {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === name) return args[i + 1];
    if (args[i].startsWith(name + '=')) return args[i].slice(name.length + 1);
  }
  return undefined;
};
const metas = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  const pair = a === '--meta' || a === '-m' ? args[i + 1] : a.startsWith('--meta=') ? a.slice(7) : undefined;
  if (pair) metas.push([pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]);
}
if (args[0] === 'env' && args[1] === 'add') {
  fs.appendFileSync(process.env.STUB_NPX_STDIN, JSON.stringify(fs.readFileSync(0, 'utf8')) + '\\n');
} else if (args[0] === 'deploy') {
  process.stdout.write('https://sorrel-testwort-a1.vercel.app\\n');
} else if (args[0] === 'list' || args[0] === 'ls') {
  const all = JSON.parse(fs.readFileSync(process.env.STUB_DEPLOYMENTS, 'utf8'));
  const matching = all.filter((d) => metas.every(([k, v]) => d.meta[k] === v));
  const start = Number(flag('--next') || 0);
  const page = matching.slice(start, start + 2);
  const next = start + 2 < matching.length ? start + 2 : null;
  const answer = { contextName: 'testwort', deployments: page, pagination: { count: page.length, next, prev: null } };
  process.stdout.write(JSON.stringify(answer, null, 2) + '\\n');
}
`;

let root: string;
let creations: BranchCreation[];
let deletions: string[];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'hotfix-preview-database-'));
  creations = [];
  deletions = [];
  for (const file of ['curl-calls', 'npx-calls', 'npx-stdin', 'github-env']) {
    writeFileSync(join(root, file), '');
  }
  writeNeon(PERMANENT);
  writeDeployments([]);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function readNeon(): NeonBranch[] {
  return (JSON.parse(readFileSync(join(root, 'neon.json'), 'utf8')) as { branches: NeonBranch[] })
    .branches;
}

function writeNeon(branches: NeonBranch[]) {
  writeFileSync(join(root, 'neon.json'), JSON.stringify({ branches }));
}

function writeDeployments(deployments: Deployment[]) {
  writeFileSync(join(root, 'deployments.json'), JSON.stringify(deployments));
}

const lines = (file: string) => readFileSync(join(root, file), 'utf8').split('\n').filter(Boolean);

const curlCalls = () => lines('curl-calls');
const npxCalls = () => lines('npx-calls').map((line) => JSON.parse(line) as string[]);
const envAddInputs = () => lines('npx-stdin').map((line) => JSON.parse(line) as string);

/** A call's words, each `--flag=value` and `KEY=value` split in two, so a flag and its positional form read alike. */
const words = (argv: string[]) => argv.flatMap((arg) => arg.split('='));

/** The Vercel subcommand words of an npx call: what follows `vercel`. */
const vercelArgs = (argv: string[]) => argv.slice(argv.indexOf('vercel') + 1);

const isCall = (argv: string[], ...command: string[]) =>
  command.every((word, index) => vercelArgs(argv)[index] === word);

/** The `--meta` pairs of a Vercel call, in either flag form. */
function metaOf(argv: string[]): Record<string, string> {
  const args = vercelArgs(argv);
  const pairs: Record<string, string> = {};
  args.forEach((arg, index) => {
    const pair =
      arg === '--meta' || arg === '-m'
        ? args[index + 1]
        : arg.startsWith('--meta=')
          ? arg.slice('--meta='.length)
          : undefined;
    if (pair) pairs[pair.slice(0, pair.indexOf('='))] = pair.slice(pair.indexOf('=') + 1);
  });
  return pairs;
}

/** Neon's branch actions and the runner's own actions, as the tests' fake Neon answers them. */
const actions: UsesHandler = (step, context): ReturnType<UsesHandler> => {
  const uses = step.uses ?? '';
  if (uses === './.github/actions/vercel-secrets-guard') {
    return { outcome: 'success', outputs: { enabled: 'true' } };
  }
  if (uses.startsWith('actions/')) return { outcome: 'success' };
  const inputs = Object.fromEntries(
    Object.entries(evaluateMap(step.with, context)).map(([key, value]) => [key, stringify(value)]),
  );
  if (uses.startsWith('neondatabase/create-branch-action@')) {
    if (!inputs.api_key || !inputs.project_id) return { outcome: 'failure' };
    const branches = readNeon();
    const existing = branches.find((branch) => branch.name === inputs.branch_name);
    // Whether the action re-applies `expires_at` to a branch it reuses is unconfirmed, so the fake
    // leaves a reused branch as it was.
    const branch = existing ?? {
      id: `br-${inputs.branch_name}`,
      name: inputs.branch_name!,
      default: false,
      parent_id: inputs.parent_branch,
      expires_at: inputs.expires_at,
    };
    if (!existing) writeNeon([...branches, branch]);
    creations.push({ inputs, created: !existing });
    return {
      outcome: 'success',
      outputs: {
        db_url: BRANCH_DIRECT,
        db_url_pooled: BRANCH_POOLED,
        db_host: BRANCH_HOST,
        db_host_pooled: BRANCH_POOLER_HOST,
        password: BRANCH_PASSWORD,
        branch_id: branch.id,
        created: String(!existing),
      },
    };
  }
  if (uses.startsWith('neondatabase/delete-branch-action@')) {
    if (!inputs.api_key || !inputs.project_id) return { outcome: 'failure' };
    const branches = readNeon();
    const gone = branches.find((b) => b.name === inputs.branch || b.id === inputs.branch);
    if (!gone) return { outcome: 'failure' };
    deletions.push(gone.id);
    writeNeon(branches.filter((b) => b !== gone));
    return { outcome: 'success' };
  }
  return undefined;
};

const stubEnv = () => ({
  STUB_CURL_CALLS: join(root, 'curl-calls'),
  STUB_NPX_CALLS: join(root, 'npx-calls'),
  STUB_NPX_STDIN: join(root, 'npx-stdin'),
  STUB_NEON: join(root, 'neon.json'),
  STUB_PROJECT: NEON_PROJECT,
  STUB_DEPLOYMENTS: join(root, 'deployments.json'),
  GITHUB_ENV: join(root, 'github-env'),
});

const STUBS = { curl: STUB_CURL, npx: STUB_NPX, npm: '#!/usr/bin/env bash\n' };

/** The `github` context of a push to `target`'s branch, or of PR `pr` from it. */
function githubContext(target: Target, pr?: number, action = 'synchronize'): Context {
  return pr === undefined
    ? { event_name: 'push', ref_name: target.branch, head_ref: '', event: {} }
    : {
        event_name: 'pull_request',
        ref_name: `${pr}/merge`,
        head_ref: target.branch,
        event: { action, number: pr, pull_request: { number: pr, head: { ref: target.branch } } },
      };
}

/** A job of `file` with only the named steps (by id or name), in the job's own order. */
function jobWith(file: string, jobName: string, keep: string[]): Job {
  const job = loadWorkflow(file).jobs[jobName];
  if (!job?.steps) throw new Error(`${file} has no job "${jobName}" with steps`);
  for (const name of keep) {
    if (!job.steps.some((step) => step.id === name || step.name === name)) {
      throw new Error(`${file}'s ${jobName} job has no step with id or name "${name}"`);
    }
  }
  return {
    ...job,
    steps: job.steps.filter(
      (step) => keep.includes(step.id ?? '') || keep.includes(step.name ?? ''),
    ),
  };
}

function writePull(target: Target, pull: Record<string, string> = PULL) {
  mkdirSync(join(root, '.vercel'), { recursive: true });
  writeFileSync(join(root, '.vercel', `.env.${target.environment}.local`), envFileText(pull));
}

/** migrate.yml's `migrate` job from its Neon branch to the address it resolves for migrating. */
async function migrate(target: Target, pr?: number, secrets: Record<string, string> = SECRETS) {
  writePull(target);
  writeFileSync(join(root, 'github-env'), '');
  rmSync(join(root, 'resolved.env'), { force: true });
  const job = jobWith('migrate.yml', 'migrate', ['guard', 'neon-branch', 'Resolve DATABASE_URL']);
  const run = await runJob(job, {
    context: {
      inputs: {
        environment: target.environment,
        'git-branch': target.branch,
        'seed-reference': false,
        'pr-number': pr === undefined ? '' : String(pr),
      },
      secrets,
      github: githubContext(target, pr),
      runner: { temp: root },
    },
    root,
    stubs: STUBS,
    env: stubEnv(),
    uses: actions,
  });
  let probeFile = '';
  try {
    probeFile = readFileSync(join(root, 'resolved.env'), 'utf8');
  } catch {
    // The step stopped before it wrote the probe's file.
  }
  return {
    result: run.result,
    log: readableLog(run.log),
    url: valueIn(readFileSync(join(root, 'github-env'), 'utf8'), 'DATABASE_URL'),
    probeUrl: valueIn(probeFile, 'DATABASE_URL'),
    outputs: calledMigrateOutputs(run.outputs),
  };
}

/** migrate.yml's `workflow_call` outputs, as deploy.yml's `needs.migrate.outputs` reads them, from its job's outputs. */
function calledMigrateOutputs(jobOutputs: Record<string, string>): Record<string, string> {
  const declared = loadWorkflow('migrate.yml').on.workflow_call?.outputs ?? {};
  return Object.fromEntries(
    Object.entries(declared).map(([name, { value }]) => [
      name,
      stringify(evaluateValue(value, { jobs: { migrate: { outputs: jobOutputs } } })),
    ]),
  );
}

function deployContext(
  target: Target,
  pr?: number,
  secrets: Record<string, string> = SECRETS,
  migrateOutputs: Record<string, string> = {},
) {
  const production = target.environment === 'production';
  return {
    needs: {
      'resolve-target': {
        result: 'success',
        outputs: {
          environment: target.environment,
          git_branch: target.branch,
          prod_flag: production ? '--prod' : '',
          alias:
            pr === undefined
              ? production
                ? ''
                : 'staging.sorrelandsalt.com'
              : `hotfix-${target.branch.replace('hotfix/', '')}.sorrelandsalt.com`,
        },
      },
      migrate: { result: 'success', outputs: migrateOutputs },
    },
    secrets,
    github: githubContext(target, pr),
    runner: { temp: root },
  };
}

/** deploy.yml's `deploy` job from its Neon branch to the deploy: what it serves, pins and deploys. */
async function deploy(
  target: Target,
  pr?: number,
  secrets: Record<string, string> = SECRETS,
  {
    migrateOutputs = {},
    also = [],
    stubs = STUBS,
    env = {},
  }: {
    migrateOutputs?: Record<string, string>;
    also?: string[];
    stubs?: Record<string, string>;
    env?: Record<string, string>;
  } = {},
) {
  writePull(target);
  const job = jobWith('deploy.yml', 'deploy', [
    'guard',
    'neon-branch',
    'Override what the pull could not read',
    'pin-database',
    'deploy',
    ...also,
  ]);
  const run = await runJob(job, {
    context: deployContext(target, pr, secrets, migrateOutputs),
    root,
    stubs,
    env: { ...stubEnv(), ...env },
    uses: actions,
  });
  const envFile = readFileSync(join(root, '.vercel', `.env.${target.environment}.local`), 'utf8');
  return { result: run.result, log: readableLog(run.log), url: valueIn(envFile, 'DATABASE_URL') };
}

/** The `--meta` deploy.yml's Deploy step gives a deployment of `target` (and PR `pr`). */
function deployMeta(target: Target, pr?: number): Record<string, string> {
  const step = loadWorkflow('deploy.yml').jobs.deploy?.steps?.find((s) => s.id === 'deploy');
  if (!step) throw new Error('deploy.yml has no Deploy step');
  const before = npxCalls().length;
  const run = runStepScript(step, {
    context: deployContext(target, pr),
    root,
    stubs: STUBS,
    env: stubEnv(),
  });
  if (run.status !== 0) throw new Error(`Deploy failed:\n${run.log}`);
  const call = npxCalls()
    .slice(before)
    .find((argv) => isCall(argv, 'deploy'));
  if (!call) throw new Error('Deploy made no deployment');
  return metaOf(call);
}

/** deploy.yml's `teardown` job, every step, as a closed PR `pr` from `target` runs it. */
async function teardown(target: Target, pr: number, secrets: Record<string, string> = SECRETS) {
  const job = loadWorkflow('deploy.yml').jobs.teardown;
  if (!job) throw new Error('deploy.yml has no teardown job');
  const run = await runJob(job, {
    context: { secrets, github: githubContext(target, pr, 'closed'), runner: { temp: root } },
    root,
    stubs: STUBS,
    env: stubEnv(),
    uses: actions,
  });
  return { result: run.result, log: readableLog(run.log) };
}

/** The name of the Neon branch PR `pr`'s preview runs on, as the migrate job creates it. */
async function branchFor(target: Target, pr: number): Promise<NeonBranch> {
  const run = await migrate(target, pr);
  const name = creations[creations.length - 1]?.inputs.branch_name;
  const branch = readNeon().find((candidate) => candidate.name === name);
  if (run.result !== 'success' || !branch) {
    throw new Error(`The migrate job made no Neon branch for PR ${pr}:\n${run.log}`);
  }
  return branch;
}

const expectSevenDaysAfter = (at: number, expiresAt: string | undefined) => {
  // RFC 3339 to the second, as Neon's `expires_at` takes it.
  expect(expiresAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/);
  expect(Math.abs(Date.parse(expiresAt!) - (at + 7 * DAY))).toBeLessThan(5 * 60 * 1000);
};

const patches = () => curlCalls().filter((call) => /(?:^| |=)PATCH(?: |$)/.test(call));

/** The ids of the Neon branches teardown deleted, by the API or by delete-branch-action. */
const deletedBranches = () => [
  ...curlCalls()
    .filter((call) => /(?:^| |=)DELETE(?: |$)/.test(call))
    .map((call) => /\/branches\/([^/\s"?]+)/.exec(call)?.[1] ?? 'unknown'),
  ...deletions,
];

describe('the Neon branch a hotfix preview runs on', () => {
  it.each([
    ['migrate job', migrate],
    ['deploy job', deploy],
  ])('the %s creates it from the production branch, named for the PR', async (_label, run) => {
    const result = await run(HOTFIX, PR);

    expect(result.result).toBe('success');
    expect(creations).toHaveLength(1);
    const { inputs } = creations[0]!;
    // The production branch is Neon's default branch, by its id or its name.
    expect(['br-main-0', 'main']).toContain(inputs.parent_branch);
    expect(inputs.branch_name).toContain(String(PR));
    expect(['main', 'staging']).not.toContain(inputs.branch_name);
    expect(inputs.api_key).toBe(NEON_KEY);
    expect(inputs.project_id).toBe(NEON_PROJECT);
  });

  it('expires 7 days after the push that created it', async () => {
    const pushedAt = Date.now();

    await migrate(HOTFIX, PR);

    expect(creations).toHaveLength(1);
    expectSevenDaysAfter(pushedAt, creations[0]!.inputs.expires_at);
  });

  it('is the same branch for the migrate job and the deploy job of one push', async () => {
    const migrated = await migrate(HOTFIX, PR);
    const served = await deploy(HOTFIX, PR);

    expect(creations.map((creation) => creation.created)).toEqual([true, false]);
    expect(creations[1]!.inputs.branch_name).toBe(creations[0]!.inputs.branch_name);
    // Preconditions: both jobs resolved an address.
    expect(migrated.url).toBeTruthy();
    expect(served.url).toBeTruthy();
    expect(database(served.url)).toEqual(database(migrated.url));
  });

  it('is reused by a later push, which moves its expiry to 7 days after that push', async () => {
    const first = await branchFor(HOTFIX, PR);
    // Five days pass before the next push.
    writeNeon(
      readNeon().map((branch) =>
        branch.id === first.id
          ? { ...branch, expires_at: new Date(Date.now() + 2 * DAY).toISOString() }
          : branch,
      ),
    );
    writeFileSync(join(root, 'curl-calls'), '');
    const pushedAt = Date.now();

    const run = await migrate(HOTFIX, PR);

    expect(run.result).toBe('success');
    expect(creations.map((creation) => creation.inputs.branch_name)).toEqual([
      first.name,
      first.name,
    ]);
    expect(readNeon().filter((branch) => branch.name === first.name)).toHaveLength(1);
    const moved = patches().filter((call) => call.includes(`/branches/${first.id}`));
    expect(moved).toHaveLength(1);
    expectSevenDaysAfter(pushedAt, /expires_at"?\s*:\s*"([^"]+)"/.exec(moved[0]!)?.[1]);
  });

  it('is a different branch for a different PR', async () => {
    const mine = await branchFor(HOTFIX, PR);
    const theirs = await branchFor(OTHER_HOTFIX, OTHER_PR);

    expect(theirs.name).not.toBe(mine.name);
    expect(creations.map((creation) => creation.created)).toEqual([true, true]);
  });

  it('is not made when Neon has no default branch to be its parent', async () => {
    writeNeon(PERMANENT.map((branch) => ({ ...branch, default: false })));

    const run = await migrate(HOTFIX, PR);

    // Precondition: Neon was asked.
    expect(curlCalls().length).toBeGreaterThan(0);
    expect(run.result).toBe('failure');
    expect(creations).toEqual([]);
    expect(run.url).toBeUndefined();
  });

  it.each(['NEON_API_KEY', 'NEON_PROJECT_ID'])(
    'is not made without %s, and the job says which secret is missing',
    async (secret) => {
      // Precondition: with every secret the same job makes the branch.
      await migrate(HOTFIX, PR);
      expect(creations).toHaveLength(1);
      creations = [];

      const run = await migrate(HOTFIX, PR, { ...SECRETS, [secret]: '' });

      expect(run.result).toBe('failure');
      expect(run.log).toContain(secret);
      expect(creations).toEqual([]);
      expect(run.url).toBeUndefined();
    },
  );

  it.each([
    ['staging', STAGING_TARGET, STAGING],
    ['production', PRODUCTION_TARGET, PRODUCTION],
  ])('is never made for %s, which keeps its named secret', async (_label, target, secret) => {
    const migrated = await migrate(target);
    const served = await deploy(target);

    expect(migrated.result).toBe('success');
    expect(migrated.url).toBe(secret);
    expect(served.url).toBe(secret);
    expect(creations).toEqual([]);
    expect(curlCalls()).toEqual([]);
  });
});

describe('the address a hotfix preview migrates and serves', () => {
  it("migrates the branch's direct address, not the pulled one", async () => {
    // Precondition: the pull names main's database, which a hotfix must never migrate.
    expect(PULL.POSTGRES_URL_NON_POOLING).toBe(MAIN_DIRECT);

    const run = await migrate(HOTFIX, PR);

    expect(run.result).toBe('success');
    expect(run.url).toBe(BRANCH_DIRECT);
    expect(new URL(run.url!).hostname).not.toContain('-pooler');
    // The probe checks the address that migrates.
    expect(run.probeUrl).toBe(BRANCH_DIRECT);
  });

  it("builds against the branch's pooled address, not the pulled one", async () => {
    expect(PULL.POSTGRES_URL).toBe(MAIN_POOLED);

    const run = await deploy(HOTFIX, PR);

    expect(run.result).toBe('success');
    expect(run.url).toBe(BRANCH_POOLED);
  });

  it("pins the pooled address as the PR branch's DATABASE_URL in Vercel before it deploys", async () => {
    const run = await deploy(HOTFIX, PR);

    expect(run.result).toBe('success');
    const calls = npxCalls();
    const pin = calls.findIndex((argv) => isCall(argv, 'env', 'add'));
    const deployed = calls.findIndex((argv) => isCall(argv, 'deploy'));
    expect(pin).toBeGreaterThanOrEqual(0);
    expect(deployed).toBeGreaterThan(pin);
    expect(words(calls[pin]!)).toEqual(
      expect.arrayContaining(['DATABASE_URL', 'preview', HOTFIX.branch]),
    );
    // The address goes in on stdin, never in argv, which any process on the runner can read.
    expect(envAddInputs().map((input) => input.trim())).toEqual([BRANCH_POOLED]);
    expect(calls[pin]!.join(' ')).not.toContain(BRANCH_PASSWORD);
    // The deployment still carries the branch it is pinned to.
    expect(metaOf(calls[deployed]!).githubCommitRef).toBe(HOTFIX.branch);
  });

  it.each([
    ['staging', STAGING_TARGET],
    ['production', PRODUCTION_TARGET],
  ])('pins nothing for %s', async (_label, target) => {
    const run = await deploy(target);

    expect(run.result).toBe('success');
    // Precondition: the job got as far as deploying.
    expect(npxCalls().some((argv) => isCall(argv, 'deploy'))).toBe(true);
    expect(npxCalls().filter((argv) => isCall(argv, 'env'))).toEqual([]);
  });

  it('fails the migrate job when the branch gives no address', async () => {
    writePull(HOTFIX);
    const run = await runJob(
      jobWith('migrate.yml', 'migrate', ['guard', 'neon-branch', 'Resolve DATABASE_URL']),
      {
        context: {
          inputs: { environment: 'preview', 'git-branch': HOTFIX.branch, 'pr-number': String(PR) },
          secrets: SECRETS,
          github: githubContext(HOTFIX, PR),
          runner: { temp: root },
        },
        root,
        stubs: STUBS,
        env: stubEnv(),
        uses: async (step, context, at) => {
          const answer = await actions(step, context, at);
          return step.uses?.startsWith('neondatabase/create-branch-action@') && answer
            ? { ...answer, outputs: { ...answer.outputs, db_url: '', db_url_pooled: '' } }
            : answer;
        },
      },
    );

    // Precondition: the branch step ran, and the pull still offers main's address to fall back on.
    expect(creations).toHaveLength(1);
    expect(readFileSync(join(root, '.vercel', '.env.preview.local'), 'utf8')).toContain(
      MAIN_DIRECT,
    );
    expect(run.result).toBe('failure');
    expect(valueIn(readFileSync(join(root, 'github-env'), 'utf8'), 'DATABASE_URL')).toBeUndefined();
  });
});

// A new copy holds production's sign-in rows, so the deploy job clears them with scripts/clear-sign-in-rows.ts before the
// preview serves it (claude-docs/design-decisions/data.md, "Clearing the sign-in rows from a database copy").
// Only a copy the push made: a reused copy was cleared when it was made, and clearing it again would sign
// every tester out on each push.
describe('clearing the sign-in rows from a new hotfix copy', () => {
  const CLEAN = 'scripts/clear-sign-in-rows.ts';

  /** The deploy job's one step that runs the clean. */
  function cleanStep(): Step {
    const found = (loadWorkflow('deploy.yml').jobs.deploy?.steps ?? []).filter((step) =>
      step.run?.includes(CLEAN),
    );
    if (found.length !== 1) {
      throw new Error(`deploy.yml's deploy job has ${found.length} steps that run ${CLEAN}, not 1`);
    }
    return found[0]!;
  }

  // The clean, under `node` or `npx` alike, records its argv and the variables it reads, then exits with
  // $STUB_CLEAN_EXIT; any other call goes on to the real node or the Vercel stub.
  const recordClean = (fallback: string) => `#!/usr/bin/env bash
if [[ " $* " == *"${CLEAN}"* ]]; then
  "${process.execPath}" -e '
    const names = ["DATABASE_URL", "DATABASE_URL_PRODUCTION", "TEST_KEEPER_EMAIL", "TEST_KEEPER_PASSWORD"];
    const env = Object.fromEntries(names.map((name) => [name, process.env[name] ?? ""]));
    require("node:fs").appendFileSync(process.env.STUB_CLEAN_CALLS, JSON.stringify({ argv: process.argv.slice(1), env }) + "\\n");
  ' -- "$@"
  exit "\${STUB_CLEAN_EXIT:-0}"
fi
exec ${fallback} "$@"
`;

  const CLEAN_STUBS = {
    ...STUBS,
    'npx-vercel': STUB_NPX,
    npx: recordClean('"$(dirname "$0")/npx-vercel"'),
    node: recordClean(`"${process.execPath}"`),
  };

  const cleanCalls = () =>
    lines('clean-calls').map(
      (line) => JSON.parse(line) as { argv: string[]; env: Record<string, string> },
    );

  const deployed = () => npxCalls().some((argv) => isCall(argv, 'deploy'));

  beforeEach(() => {
    writeFileSync(join(root, 'clean-calls'), '');
  });

  /** The deploy job's other steps that can run once the clean has failed: by `failure()`, or by reading the clean's outcome. */
  function onFailedClean(clean: Step): string[] {
    return (loadWorkflow('deploy.yml').jobs.deploy?.steps ?? [])
      .filter((step) => !step.run?.includes(CLEAN))
      .filter((step) => {
        const condition = String(step.if ?? '');
        return (
          /\bfailure\s*\(/.test(condition) ||
          (clean.id !== undefined && condition.includes(`steps.${clean.id}.`))
        );
      })
      .map((step) => step.id ?? step.name ?? '');
  }

  /** A push to the hotfix PR: the migrate job, then the deploy job reading what migrate.yml handed it. */
  async function push(exit = '0') {
    const migrated = await migrate(HOTFIX, PR);
    if (migrated.result !== 'success') throw new Error(`The migrate job failed:\n${migrated.log}`);
    const step = cleanStep();
    const run = await deploy(HOTFIX, PR, SECRETS, {
      migrateOutputs: migrated.outputs,
      also: [step.id ?? step.name ?? '', ...onFailedClean(step)],
      stubs: CLEAN_STUBS,
      env: { STUB_CLEAN_CALLS: join(root, 'clean-calls'), STUB_CLEAN_EXIT: exit },
    });
    return { created: creations[0]?.created, run };
  }

  it("clears the copy the push made, through the copy's own address", async () => {
    const { created, run } = await push();

    // Precondition: this push made the copy.
    expect(created).toBe(true);
    expect(run.result, run.log).toBe('success');
    expect(deployed()).toBe(true);

    const calls = cleanCalls();
    expect(calls).toHaveLength(1);
    expect([BRANCH_DIRECT, BRANCH_POOLED]).toContain(calls[0]!.env.DATABASE_URL);
    // Production's address is there only for the clean to compare the target with.
    expect(calls[0]!.env.DATABASE_URL_PRODUCTION).toBe(PRODUCTION);
    expect(calls[0]!.env.TEST_KEEPER_EMAIL).toBe(SECRETS.TEST_KEEPER_EMAIL);
    expect(calls[0]!.env.TEST_KEEPER_PASSWORD).toBe(SECRETS.TEST_KEEPER_PASSWORD);
  });

  it('runs after the step that makes the copy and before the deploy', () => {
    const steps = loadWorkflow('deploy.yml').jobs.deploy?.steps ?? [];
    const at = (find: (step: Step) => boolean) => steps.findIndex(find);
    const copy = at((step) => step.id === 'neon-branch');
    cleanStep();
    const clean = at((step) => Boolean(step.run?.includes(CLEAN)));
    const deploying = at((step) => step.id === 'deploy');

    expect(copy).toBeGreaterThanOrEqual(0);
    expect(clean).toBeGreaterThan(copy);
    expect(deploying).toBeGreaterThan(clean);
  });

  it('takes no address from a DATABASE_URL secret, and names production’s only for the comparison', () => {
    const { env = {}, ...rest } = cleanStep();
    const { DATABASE_URL_PRODUCTION: _comparison, ...others } = env as Record<string, unknown>;

    // Precondition: the step hands the clean an address and production's, so the scan below reads a step that has them.
    expect(Object.keys(env)).toEqual(
      expect.arrayContaining(['DATABASE_URL', 'DATABASE_URL_PRODUCTION']),
    );
    expect(JSON.stringify({ ...rest, env: others })).not.toMatch(
      /secrets\s*\.\s*DATABASE_URL|DATABASE_URL_PRODUCTION/,
    );
  });

  it('puts no address or password on the command line', async () => {
    const { run } = await push();

    expect(run.result, run.log).toBe('success');
    const [call] = cleanCalls();
    // Precondition: the clean ran, with its address in the environment.
    expect(call?.argv.join(' ')).toContain(CLEAN);
    expect(call?.env.DATABASE_URL).toMatch(/^postgresql:/);

    const argv = call!.argv.join(' ');
    for (const secret of [
      BRANCH_PASSWORD,
      ENDPOINT,
      'np_Main5',
      SECRETS.TEST_KEEPER_EMAIL!,
      SECRETS.TEST_KEEPER_PASSWORD!,
    ]) {
      expect(argv).not.toContain(secret);
    }
  });

  it('does not clear a copy an earlier push made', async () => {
    await migrate(HOTFIX, PR);
    creations = [];

    const { created, run } = await push();

    // Precondition: the copy already existed, and the deploy went ahead.
    expect(created).toBe(false);
    expect(run.result, run.log).toBe('success');
    expect(deployed()).toBe(true);
    expect(cleanCalls()).toEqual([]);
  });

  it('fails the deploy, and deploys nothing, when the clean fails', async () => {
    const { created, run } = await push('1');

    // Precondition: the copy was new, so the clean ran.
    expect(created).toBe(true);
    expect(cleanCalls()).toHaveLength(1);
    expect(run.result).toBe('failure');
    expect(deployed()).toBe(false);
  });

  it('deletes a new copy whose clean failed, so the next push makes a fresh one and clears it', async () => {
    const first = await push('1');
    const name = creations[0]?.inputs.branch_name;

    // Precondition: the first push made the copy, the deploy job found it there, and its clean failed.
    expect(first.created).toBe(true);
    expect(creations[1]).toMatchObject({ inputs: { branch_name: name }, created: false });
    expect(cleanCalls()).toHaveLength(1);
    expect(first.run.result).toBe('failure');

    expect(readNeon().filter((branch) => branch.name === name)).toEqual([]);

    creations = [];
    writeFileSync(join(root, 'clean-calls'), '');
    const second = await push();

    expect(second.created).toBe(true);
    expect(second.run.result, second.run.log).toBe('success');
    expect(cleanCalls()).toHaveLength(1);
  });
});

describe('teardown of a closed hotfix PR', () => {
  /** Three pushes of PR 42, one of PR 43, and the staging and production deployments, interleaved. */
  function seedDeployments() {
    const mine = deployMeta(HOTFIX, PR);
    const theirs = deployMeta(OTHER_HOTFIX, OTHER_PR);
    const staging = deployMeta(STAGING_TARGET);
    const production = deployMeta(PRODUCTION_TARGET);
    const deployment = (id: string, meta: Record<string, string>): Deployment => ({
      id,
      url: `sorrel-${id}.vercel.app`,
      meta,
    });
    writeDeployments([
      deployment('dpl_testwort_fix_3', mine),
      deployment('dpl_testwort_staging', staging),
      deployment('dpl_testwort_fix_2', mine),
      deployment('dpl_testwort_other', theirs),
      deployment('dpl_testwort_main', production),
      deployment('dpl_testwort_fix_1', mine),
    ]);
    writeFileSync(join(root, 'npx-calls'), '');
  }

  /** The deployments the job removed, by id, whether it named them by id or by URL. */
  const removed = () =>
    npxCalls()
      .filter((argv) => isCall(argv, 'remove') || isCall(argv, 'rm'))
      .flatMap((argv) => vercelArgs(argv).slice(1))
      .filter((arg) => !arg.startsWith('-'))
      .map((arg) => arg.replace(/^https:\/\//, '').replace(/^sorrel-(.*)\.vercel\.app$/, '$1'));

  it("deletes the PR's Neon branch and no other", async () => {
    const mine = await branchFor(HOTFIX, PR);
    const theirs = await branchFor(OTHER_HOTFIX, OTHER_PR);
    writeFileSync(join(root, 'curl-calls'), '');

    const run = await teardown(HOTFIX, PR);

    expect(run.result).toBe('success');
    expect(deletedBranches()).toEqual([mine.id]);
    expect(deletedBranches()).not.toContain(theirs.id);
    expect(deletedBranches()).not.toContain('br-main-0');
    expect(deletedBranches()).not.toContain('br-staging-1');
  });

  it("removes the DATABASE_URL pinned to the PR's branch", async () => {
    await branchFor(HOTFIX, PR);

    const run = await teardown(HOTFIX, PR);

    expect(run.result).toBe('success');
    const unpinned = npxCalls().filter(
      (argv) => isCall(argv, 'env', 'rm') || isCall(argv, 'env', 'remove'),
    );
    expect(unpinned).toHaveLength(1);
    expect(words(unpinned[0]!)).toEqual(
      expect.arrayContaining(['DATABASE_URL', 'preview', HOTFIX.branch]),
    );
  });

  it('removes every deployment the PR made, across pages, and no other', async () => {
    await branchFor(HOTFIX, PR);
    seedDeployments();

    const run = await teardown(HOTFIX, PR);

    expect(run.result).toBe('success');
    // Precondition: the PR's three deployments do not fit on one page of the list.
    expect(npxCalls().filter((argv) => isCall(argv, 'list') || isCall(argv, 'ls')).length).toBe(2);
    expect(removed().sort()).toEqual([
      'dpl_testwort_fix_1',
      'dpl_testwort_fix_2',
      'dpl_testwort_fix_3',
    ]);
  });

  it('still removes the alias', async () => {
    const run = await teardown(HOTFIX, PR);

    expect(run.result).toBe('success');
    expect(npxCalls().some((argv) => isCall(argv, 'alias', 'remove'))).toBe(true);
  });

  it('succeeds with nothing left to take away, deleting and removing nothing', async () => {
    // No branch, no deployment: an earlier run took them, or the PR never deployed.
    const run = await teardown(HOTFIX, PR);

    // Precondition: it looked, rather than skipping.
    expect(curlCalls().some((call) => call.includes(`/projects/${NEON_PROJECT}/branches`))).toBe(
      true,
    );
    expect(npxCalls().some((argv) => isCall(argv, 'list') || isCall(argv, 'ls'))).toBe(true);
    expect(run.result).toBe('success');
    expect(deletedBranches()).toEqual([]);
    expect(removed()).toEqual([]);
  });

  it.each(['NEON_API_KEY', 'NEON_PROJECT_ID'])(
    'fails without %s, saying which secret is missing',
    async (secret) => {
      const branch = await branchFor(HOTFIX, PR);
      writeFileSync(join(root, 'curl-calls'), '');

      const run = await teardown(HOTFIX, PR, { ...SECRETS, [secret]: '' });

      expect(run.result).toBe('failure');
      expect(run.log).toContain(secret);
      expect(readNeon().map((b) => b.id)).toContain(branch.id);
    },
  );
});

describe('the log', () => {
  const SECRET_TEXT = [
    BRANCH_DIRECT,
    BRANCH_POOLED,
    BRANCH_PASSWORD,
    BRANCH_HOST,
    BRANCH_POOLER_HOST,
    ENDPOINT,
    MAIN_DIRECT,
    MAIN_POOLED,
    NEON_KEY,
    VERCEL_TOKEN,
  ];

  it('names the branch, and no address, password, endpoint id or key, in any job', async () => {
    const migrated = await migrate(HOTFIX, PR);
    const served = await deploy(HOTFIX, PR);
    const name = creations[0]?.inputs.branch_name;
    const torn = await teardown(HOTFIX, PR);

    // Preconditions: every job ran, made its calls, and said which branch it worked on.
    expect([migrated.result, served.result, torn.result]).toEqual([
      'success',
      'success',
      'success',
    ]);
    expect(name).toBeTruthy();
    expect(envAddInputs()).toHaveLength(1);
    expect(deletedBranches()).toHaveLength(1);
    for (const log of [migrated.log, served.log, torn.log]) {
      expect(log).toContain(name);
      for (const text of SECRET_TEXT) expect(log).not.toContain(text);
    }
  });
});
