import { spawn } from 'node:child_process';
import { createServer, get, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { SERVERS_READY } from '../e2e/servers';
import { fromRoot } from '../support/paths';
import type { ServersRun } from './types';

// An answer on the first port says something is listening, not that it is this checkout's e2e build:
// a run that trusts it skips the build and tests whatever answers. The script refuses instead, and
// names what answered, rather than rebuilding `.next-e2e` under a server it would then leave running.
// Every port the run needs is held by a stand-in here, so no build and no `next start` can begin.

const STAND_IN = 'mc32-stand-in';
// With one worker the run needs the first slot, the configured-providers server and the compendium-cache server.
const OFFSETS = [0, 99, 100];

const standIns: Server[] = [];

afterEach(async () => {
  await Promise.all(standIns.splice(0).map((server) => new Promise((done) => server.close(done))));
});

function listen(port: number): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = createServer((_request, response) => {
      response.setHeader('Server', STAND_IN);
      response.end('not an e2e server');
    });
    server.once('error', reject);
    server.listen(port, () => resolve(server));
  });
}

/** A port block whose every port a stand-in holds; a block with a port already taken is tried again elsewhere. */
async function holdPortBlock(): Promise<number> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const base = 20_000 + Math.floor(Math.random() * 20_000);
    const held = await Promise.allSettled(OFFSETS.map((offset) => listen(base + offset)));
    const servers = held.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
    if (servers.length === OFFSETS.length) {
      standIns.push(...servers);
      return base;
    }
    await Promise.all(servers.map((server) => new Promise((done) => server.close(done))));
  }
  throw new Error('No free port block for the stand-ins');
}

// Through node:http, which the unit project's MSW does not intercept, as it does fetch.
const serverHeader = (url: string): Promise<string | string[] | undefined> =>
  new Promise((resolve, reject) => {
    get(url, (response) => {
      response.resume();
      resolve(response.headers.server);
    }).on('error', reject);
  });

/** Runs the script as Playwright's `webServer` entry does, off CI, until it exits, reports ready, or 30 s pass. */
function runServers(base: number): Promise<ServersRun> {
  const { CI: _ci, E2E_SLOT_SERVERS_ONLY: _slotsOnly, ...env } = process.env;
  const child = spawn(
    fromRoot('node_modules/.bin/tsx'),
    ['scripts/e2e-servers.ts', '--playwright'],
    {
      cwd: fromRoot(),
      env: { ...env, E2E_PORT_BASE: String(base), E2E_WORKERS: '1' },
      detached: true,
    },
  );
  let output = '';
  return new Promise((resolve) => {
    const stop = () => {
      try {
        process.kill(-child.pid!, 'SIGTERM');
      } catch {
        // Already gone.
      }
    };
    // A deadline, not a sleep: it stops a run that neither refuses nor reports ready.
    AbortSignal.timeout(30_000).addEventListener('abort', stop);
    const read = (chunk: Buffer) => {
      output += chunk.toString();
      if (output.includes(SERVERS_READY)) stop();
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', (code) => {
      resolve({ code, output });
    });
  });
}

describe('e2e-servers.ts, when the first port already answers', () => {
  it('refuses before building, naming what is on that port', async () => {
    const base = await holdPortBlock();
    // Precondition: the first port answers, and with something that is not an e2e server.
    expect(await serverHeader(`http://localhost:${base}`)).toBe(STAND_IN);

    const run = await runServers(base);

    expect(run.output).not.toContain(SERVERS_READY);
    expect(run.output).not.toContain('build skipped');
    expect(run.output).not.toContain('Building');
    expect(run.code).not.toBe(0);
    expect(run.code).not.toBeNull();
    expect(run.output).toContain(String(base));
    // What answered: the stand-in's own name, or the process holding the port (this test's).
    expect(run.output.includes(STAND_IN) || run.output.includes(String(process.pid))).toBe(true);
  }, 60_000);
});
