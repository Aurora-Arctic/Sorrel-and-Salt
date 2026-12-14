/**
 * Read-only check of a database copy: does it hold a live test Keeper? Only a whole clean adds that Keeper and
 * production never holds it, so its absence says the copy still carries production's sign-in rows. deploy.yml runs
 * this on each staging push and starts clear-sign-in-rows.yml when it answers `keeper=missing`
 * (claude-docs/ci/deploy.md, "Clearing the sign-in rows on the staging copy"). Nothing printed carries an address
 * or the Keeper's email.
 */

import { appendFileSync } from 'node:fs';

import postgres from 'postgres';

import { withoutClientOnlyParams } from '../src/db/connection-url.ts';
import { CleanRefused, assertNotProduction } from './clear-sign-in-rows.ts';
import type { FindTestKeeperOptions } from './types.ts';

export async function findTestKeeper(options: FindTestKeeperOptions): Promise<boolean> {
  const { databaseUrl, productionUrl, email } = options;
  assertNotProduction(databaseUrl, productionUrl);

  const sql = postgres(withoutClientOnlyParams(databaseUrl), {
    max: 1,
    connect_timeout: 10,
    idle_timeout: 1,
    prepare: false,
    onnotice: () => {},
  });
  try {
    const rows = await sql`
      select 1 from users where email = ${email.trim().toLowerCase()} and deleted_at is null limit 1
    `;
    return rows.length > 0;
  } finally {
    try {
      await sql.end({ timeout: 5 });
    } catch {
      /* the connection never opened */
    }
  }
}

/** Writes the answer to the step output and returns the exit code: 0 with an answer, 1 without one. */
export async function reportTestKeeper(
  env: Readonly<Record<string, string | undefined>>,
  find: (options: FindTestKeeperOptions) => Promise<boolean> = findTestKeeper,
): Promise<number> {
  const { DATABASE_URL: databaseUrl, DATABASE_URL_PRODUCTION: productionUrl } = env;
  const email = env.TEST_KEEPER_EMAIL;
  if (!databaseUrl || !email?.trim()) {
    console.error(
      '::error::DATABASE_URL and TEST_KEEPER_EMAIL are both required. No answer was given.',
    );
    return 1;
  }
  try {
    const found = await find({ databaseUrl, productionUrl, email });
    if (env.GITHUB_OUTPUT) {
      appendFileSync(env.GITHUB_OUTPUT, `keeper=${found ? 'present' : 'missing'}\n`);
    }
    return 0;
  } catch (error) {
    // Only the error's name and code: a driver's message can quote the address.
    const { name = 'Error', code = 'no code' } = error as { name?: string; code?: string };
    console.error(
      `::error::${error instanceof CleanRefused ? error.message : `The check failed (${name}, ${code}). No answer was given.`}`,
    );
    return 1;
  }
}

if (import.meta.main) {
  process.exit(await reportTestKeeper(process.env));
}
