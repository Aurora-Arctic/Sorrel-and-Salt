import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CleanRefused, assertNotProduction } from '../../scripts/clear-sign-in-rows';
import { findTestKeeper, reportTestKeeper } from '../../scripts/find-test-keeper';
import { fromRoot } from '../support/paths';
import type { DropRun as ScriptRun } from './types';

// The read-only check deploy.yml runs on each staging push: is the test Keeper, which only a whole clean adds, in
// staging's copy? A copy fresh from production never holds it, so its absence starts clear-sign-in-rows.yml
// (claude-docs/design-decisions/data.md, "Clearing the sign-in rows from a database copy"). The check refuses
// production's endpoint with the clean's own comparison. `.invalid` hosts never resolve.

vi.mock('../../scripts/clear-sign-in-rows', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../scripts/clear-sign-in-rows')>();
  return { ...actual, assertNotProduction: vi.fn(actual.assertNotProduction) };
});

const PRODUCTION_DIRECT =
  'postgresql://main_owner:np_Main5@ep-testwort-main-a1b2c3.us-east-2.aws.neon.invalid/neondb?sslmode=require';
const PRODUCTION_POOLED =
  'postgresql://main_owner:np_Main5@ep-testwort-main-a1b2c3-pooler.us-east-2.aws.neon.invalid/neondb?sslmode=require';
const STAGING =
  'postgresql://staging_owner:np_Staging7@ep-testwort-staging-d4e5f6-pooler.us-east-2.aws.neon.invalid/neondb';
const KEEPER_EMAIL = 'testwort-keeper@find-test-keeper.test';

/** Every part of an address or the Keeper's email that a printed line must never carry. */
const SECRET_PARTS = [
  STAGING,
  PRODUCTION_DIRECT,
  'np_Staging7',
  'np_Main5',
  'ep-testwort-staging-d4e5f6',
  'ep-testwort-main-a1b2c3',
  KEEPER_EMAIL,
  'testwort-keeper',
];

const carried = (text: string) => SECRET_PARTS.filter((part) => text.includes(part));

let root: string;
let outputFile: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'find-test-keeper-'));
  outputFile = join(root, 'github-output');
  writeFileSync(outputFile, '');
  vi.mocked(assertNotProduction).mockClear();
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  vi.restoreAllMocks();
});

const ENV = () => ({
  DATABASE_URL: STAGING,
  DATABASE_URL_PRODUCTION: PRODUCTION_DIRECT,
  TEST_KEEPER_EMAIL: KEEPER_EMAIL,
  GITHUB_OUTPUT: outputFile,
});

/** Everything `reportTestKeeper` printed, on either stream. */
function capturePrinted(): () => string {
  const lines: string[] = [];
  const record = (...args: unknown[]) => {
    lines.push(args.map(String).join(' '));
  };
  vi.spyOn(console, 'log').mockImplementation(record);
  vi.spyOn(console, 'info').mockImplementation(record);
  vi.spyOn(console, 'warn').mockImplementation(record);
  vi.spyOn(console, 'error').mockImplementation(record);
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    lines.push(String(chunk));
    return true;
  });
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    lines.push(String(chunk));
    return true;
  });
  return () => lines.join('\n');
}

describe('findTestKeeper refuses production', () => {
  it.each([
    ['production’s pooled endpoint, production given direct', PRODUCTION_POOLED, PRODUCTION_DIRECT],
    ['production’s direct endpoint, production given pooled', PRODUCTION_DIRECT, PRODUCTION_POOLED],
  ])('refuses %s, through the clean’s own check', async (_name, target, production) => {
    await expect(
      findTestKeeper({ databaseUrl: target, productionUrl: production, email: KEEPER_EMAIL }),
    ).rejects.toBeInstanceOf(CleanRefused);

    // The refusal is the clean's comparison, called with these two addresses, not a copy of it.
    expect(assertNotProduction).toHaveBeenCalledWith(target, production);
  });

  it.each([
    ['unset', undefined],
    ['empty', ''],
  ])('refuses when production’s address is %s, since nothing can be compared', async (_n, prod) => {
    await expect(
      findTestKeeper({ databaseUrl: STAGING, productionUrl: prod, email: KEEPER_EMAIL }),
    ).rejects.toBeInstanceOf(CleanRefused);
  });
});

describe('reportTestKeeper', () => {
  it.each([
    [true, 'present'],
    [false, 'missing'],
  ] as const)(
    'when the lookup answers %s, exits 0 with keeper=%s as its step output',
    async (found, result) => {
      const printed = capturePrinted();
      const find = vi.fn(async () => found);

      const code = await reportTestKeeper(ENV(), find);

      // Precondition: the lookup was asked about staging's copy, against production's address, for the Keeper.
      expect(find).toHaveBeenCalledWith({
        databaseUrl: STAGING,
        productionUrl: PRODUCTION_DIRECT,
        email: KEEPER_EMAIL,
      });
      expect(code).toBe(0);
      expect(readFileSync(outputFile, 'utf8').trim().split('\n')).toContain(`keeper=${result}`);
      expect(carried(printed())).toEqual([]);
    },
  );

  it('exits 1 with no step output, and prints neither address nor the email, when the lookup throws one', async () => {
    const printed = capturePrinted();
    const leaky = Object.assign(new Error(`connect failed for ${STAGING} as ${KEEPER_EMAIL}`), {
      code: 'ENOTFOUND',
    });

    const code = await reportTestKeeper(ENV(), async () => {
      throw leaky;
    });

    expect(code).toBe(1);
    expect(readFileSync(outputFile, 'utf8')).not.toMatch(/keeper=/);
    // Precondition: it did print why it failed, so the absence below is a filtered message, not silence.
    expect(printed()).not.toBe('');
    expect(carried(printed())).toEqual([]);
  });

  it.each(['DATABASE_URL', 'TEST_KEEPER_EMAIL'] as const)(
    'exits 1 without looking when %s is unset',
    async (name) => {
      capturePrinted();
      const find = vi.fn(async () => true);

      const code = await reportTestKeeper({ ...ENV(), [name]: undefined }, find);

      expect(code).toBe(1);
      expect(find).not.toHaveBeenCalled();
      expect(readFileSync(outputFile, 'utf8')).not.toMatch(/keeper=/);
    },
  );
});

function runCheck(env: Record<string, string>): Promise<ScriptRun> {
  return new Promise((resolve) => {
    execFile(
      fromRoot('node_modules/.bin/tsx'),
      ['scripts/find-test-keeper.ts'],
      {
        cwd: fromRoot(),
        env: { ...process.env, ...env },
        timeout: 60_000,
        encoding: 'utf8',
      },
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

describe('npx tsx scripts/find-test-keeper.ts', () => {
  it.each([
    ['refused, given production’s endpoint', PRODUCTION_POOLED],
    ['unable to reach a host that never resolves', STAGING],
  ])(
    'exits 1 when %s, printing neither address nor the email',
    async (_name, target) => {
      const run = await runCheck({ ...ENV(), DATABASE_URL: target });

      expect(run.code).toBe(1);
      expect(readFileSync(outputFile, 'utf8')).not.toMatch(/keeper=/);
      expect(carried(run.output)).toEqual([]);
    },
    70_000,
  );
});
