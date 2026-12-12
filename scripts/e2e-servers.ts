#!/usr/bin/env node
// Leaves the e2e servers running between local runs; after a code change, stop it and start it again
// (claude-docs/testing/e2e.md, "Keeping the servers warm").
// Usage: npm run e2e:servers. Run through `tsx` because the server list is TypeScript (tests/e2e/servers.ts).

import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { SERVERS_READY, allServers, slotServers } from '../tests/e2e/servers.ts';

// Each server's output, one file per port, kept off the runner's console. Outside `.reports/test-results/`,
// which Playwright empties when a run starts; CI uploads it with the report when a run fails.
const SERVER_LOGS = '.reports/e2e-servers';

// `--playwright` is how playwright.config.ts's one `webServer` entry runs this: a build is skipped when the slot servers are already
// up (as `reuseExistingServer` did), and SERVERS_READY is printed for the entry to wait for.
const forPlaywright = process.argv.includes('--playwright');
// Read by its literal name, which the .env.example guard scans for; tests/e2e/servers.ts sets it as `SLOTS_ONLY`.
const servers = forPlaywright && process.env.E2E_SLOT_SERVERS_ONLY ? slotServers : allServers;

// Written when this script starts servers, so a later run can tell this checkout's warm servers from
// something else on the same port. Under `.reports/`, which is per checkout and git-ignored.
const MARKER = `${SERVER_LOGS}/owner.json`;

/** True when the marker names this checkout and a process that is still running. */
function ownMarkerIsLive(): boolean {
  if (!existsSync(MARKER)) return false;
  try {
    const marker = JSON.parse(readFileSync(MARKER, 'utf8')) as { pid: number; checkout: string };
    if (marker.checkout !== process.cwd()) return false;
    process.kill(marker.pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** What answers on a port, for the refusal message: its `Server` header, else that it sent none. */
async function describeAnswer(url: string): Promise<string> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
    const header = response.headers.get('server');
    return header
      ? `a server that sends "Server: ${header}"`
      : 'a server that sends no Server header';
  } catch {
    return 'something that did not finish answering';
  }
}

const READY_TIMEOUT_MS = 60_000;
const [first] = servers;

async function answers(url: string): Promise<boolean> {
  try {
    await fetch(url, { signal: AbortSignal.timeout(2_000) });
    return true;
  } catch {
    return false;
  }
}

async function waitUntilUp(url: string): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (await answers(url)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`${url} did not answer within ${READY_TIMEOUT_MS / 1000} s`);
}

// The build always runs, so "restart after a code change" also rebuilds and a
// stale build cannot be served. It takes the first slot's environment, as the
// config's `npm run build && npm run start` does.
const firstAnswers = !process.env.CI && (await answers(first.url));
if (firstAnswers && !ownMarkerIsLive()) {
  // Building under a stranger's server would test whatever it serves, so stop before the build.
  console.error(
    `${first.url} already answers with ${await describeAnswer(first.url)}, and this checkout did not start it.\n` +
      'Stop whatever holds that port, or choose another E2E_PORT_BASE, then run again.',
  );
  process.exit(1);
}
if (forPlaywright && firstAnswers) {
  console.log('Servers already up, build skipped');
} else {
  console.log('Building .next-e2e ...');
  const build = spawnSync('npm', ['run', 'build'], {
    stdio: forPlaywright ? ['ignore', 'ignore', 'inherit'] : 'inherit',
    env: { ...process.env, ...first.env },
  });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

// Each server is its own process group, so one signal reaches `next` and not
// only the `npm` that started it.
const children: ChildProcess[] = [];
let wroteMarker = false;
function stopAll(code: number): never {
  if (wroteMarker) rmSync(MARKER, { force: true });
  for (const child of children) {
    try {
      if (child.pid) process.kill(-child.pid, 'SIGTERM');
    } catch {
      // Already gone.
    }
  }
  process.exit(code);
}
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

const started = Date.now();
const results = await Promise.allSettled(
  servers.map(async (server) => {
    if (await answers(server.url)) {
      console.log(`${server.url}  already up, left alone`);
      return;
    }
    mkdirSync(SERVER_LOGS, { recursive: true });
    // Truncated, so the file holds this start's output alone.
    const log = openSync(`${SERVER_LOGS}/${new URL(server.url).port}.log`, 'w');
    const child = spawn('npm', ['run', 'start'], {
      detached: true,
      stdio: ['ignore', log, log],
      env: { ...process.env, ...server.env },
    });
    children.push(child);
    if (!wroteMarker) {
      writeFileSync(MARKER, JSON.stringify({ pid: process.pid, checkout: process.cwd() }));
      wroteMarker = true;
    }
    child.on('exit', (code) => {
      console.error(`${server.url}  exited (${code}); stopping the rest`);
      stopAll(1);
    });
    await waitUntilUp(server.url);
    console.log(`${server.url}  up`);
  }),
);

const failed = results.filter((result) => result.status === 'rejected');
if (failed.length > 0) {
  for (const result of failed) console.error((result as PromiseRejectedResult).reason.message);
  stopAll(1);
}
console.log(
  `${servers.length} ${SERVERS_READY} in ${((Date.now() - started) / 1000).toFixed(1)} s. Ctrl-C stops them.`,
);

// Keep the process alive; the servers are children, and the signal handlers end it.
setInterval(() => {}, 1 << 30);
