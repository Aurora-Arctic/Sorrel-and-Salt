import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { fromRoot } from '../support/paths';
import { envFileEntries, isGitIgnored, readSource } from '../support/repo-scan';
import type { ComposeService } from './types';

// Tailscale runs inside the dev container so the Plannotator Inbox can serve itself over the
// owner's tailnet (claude-docs/docker.md). These hold the files that set it up; the sign-in, the
// phone and the refusal of another account are checked by hand.

const COMPOSE = '.devcontainer/docker-compose.yml';
const DEVCONTAINER_JSON = '.devcontainer/devcontainer.json';
const START_SCRIPT = 'Docker/devcontainer-start.sh';
const INBOX_SCRIPT = 'Docker/inbox-start.sh';

function devcontainerService(): ComposeService {
  const compose = parse(readSource(COMPOSE)) as { services?: Record<string, ComposeService> };
  return compose.services?.devcontainer ?? {};
}

// The bind mount whose host side is `./<folder>`, as `{ source, target }`.
function bindMount(service: ComposeService, folder: string) {
  for (const volume of service.volumes ?? []) {
    if (typeof volume !== 'string') continue;
    const [source, target] = volume.split(':');
    if (source === `./${folder}`) return { source, target };
  }
  return undefined;
}

// A string setting of devcontainer.json, read by pattern because the file is JSON with comments.
function devcontainerSetting(key: string): string {
  const match = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(
    readSource(DEVCONTAINER_JSON),
  );
  return match?.[1] ?? '';
}

// A shell script with each `\`-continued line joined to the next, so a command is one line.
const joinedScript = (file: string) => readSource(file).replace(/\\\n\s*/g, ' ');

// The body of every `while ...; do ... done` loop in a shell script.
function loopBodies(script: string): string[] {
  return [...script.matchAll(/^\s*while\b[^\n]*\bdo\s*\n([\s\S]*?)^\s*done\b/gm)].map(
    ([, body]) => body,
  );
}

// The lines inside the start script's restart loops that run tailscaled, sudo or not.
const TAILSCALED = /^\s*(?:exec\s+)?(?:sudo\s+(?:-\S+\s+)*)?(?:\S*\/)?tailscaled\b.*$/gm;
const tailscaledInLoops = () =>
  loopBodies(joinedScript(START_SCRIPT)).flatMap((body) =>
    [...body.matchAll(TAILSCALED)].map(([line]) => line),
  );

describe('tailscaled in the dev container', () => {
  it('runs tailscaled with userspace networking in a restart loop, with no capability or device added', () => {
    const service = devcontainerService();
    const loops = loopBodies(joinedScript(START_SCRIPT));

    // Preconditions: the service and the start script's existing restart loop were found.
    expect(service.command).toEqual(['sh', `/app/${START_SCRIPT}`]);
    expect(loops.some((body) => /tcp-forward\.cjs/.test(body))).toBe(true);

    const tailscaled = tailscaledInLoops();
    expect(tailscaled).toHaveLength(1);
    expect(tailscaled[0]).toMatch(/--tun[= ]userspace-networking\b/);

    expect(service.cap_add).toBeUndefined();
    expect(service.devices).toBeUndefined();
    expect(service.privileged).not.toBe(true);
  });

  it('lets the node user run tailscale without sudo', () => {
    const [tailscaled] = tailscaledInLoops();
    const scripts = [START_SCRIPT, INBOX_SCRIPT]
      .filter((file) => existsSync(fromRoot(file)))
      .map(joinedScript)
      .join('\n');

    // Precondition: the tailscaled command was found.
    expect(tailscaled ?? '').toMatch(/tailscaled/);

    // Either tailscaled runs as node itself, or node is made the operator of a root tailscaled.
    const runsAsNode = !/^\s*(?:exec\s+)?sudo\b/.test(tailscaled);
    const nodeIsOperator = /--operator[= ]["']?(?:node|\$USER|\$\(id -un\))\b/.test(scripts);
    expect(runsAsNode || nodeIsOperator).toBe(true);
  });

  it("keeps tailscaled's state in a git-ignored Docker/tailscale-home that initializeCommand creates", () => {
    const service = devcontainerService();
    const command = devcontainerSetting('initializeCommand');

    // Preconditions: the existing state folders are mounted, created and ignored the same way.
    expect(bindMount(service, 'claude-home')?.target).toBe('/home/node/.claude');
    expect(command).toContain('/Docker/claude-home');
    expect(isGitIgnored('Docker/claude-home')).toBe(true);

    const mount = bindMount(service, 'tailscale-home');
    expect(mount?.target ?? '').toMatch(/^\//);
    expect(command).toContain('/Docker/tailscale-home');
    expect(isGitIgnored('Docker/tailscale-home')).toBe(true);

    // tailscaled is told to keep its state under the mounted folder.
    const target = (mount?.target ?? '\0').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    expect(tailscaledInLoops()[0] ?? '').toMatch(
      new RegExp(`--(?:statedir|state)[= ]["']?${target}(?:/|["'\\s]|$)`),
    );
  });
});

describe('TS_AUTHKEY', () => {
  it('reaches the container as `${TS_AUTHKEY:-}`, so a missing Docker/.env is not an error', () => {
    const environment = devcontainerService().environment ?? {};

    // Precondition: the environment block was read, and holds the existing optional key.
    expect(environment.LLAMA_API_KEY).toBe('${LLAMA_API_KEY:-}');

    expect(environment.TS_AUTHKEY).toBe('${TS_AUTHKEY:-}');
  });

  it('is named in Docker/.env.example with no value', () => {
    const entries = envFileEntries('Docker/.env.example');

    // Precondition: the example's entries were read.
    expect(entries.get('LLAMA_API_KEY')).toBe('');

    expect(entries.get('TS_AUTHKEY')).toBe('');
  });
});

describe('the Inbox start', () => {
  let dir: string | undefined;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  // Each state is how the real `tailscale` CLI answers: signed in, signed out, and no daemon.
  const TAILSCALE_STUB = `#!/bin/sh
case "$STUB_TAILSCALE" in
  running)
    [ "$1 $2" = "status --json" ] && echo '{"BackendState":"Running","Self":{"UserID":1}}'
    exit 0 ;;
  logged-out)
    if [ "$1 $2" = "status --json" ]; then echo '{"BackendState":"NeedsLogin"}'; exit 0; fi
    echo 'Logged out.'; exit 1 ;;
  *)
    echo 'failed to connect to local Tailscale daemon' >&2; exit 1 ;;
esac
`;
  const PLANNOTATOR_STUB = `#!/bin/sh
echo "$*" >> "$STUB_LOG"
`;

  function startInbox(state: 'running' | 'logged-out' | 'no-daemon') {
    const stubs = mkdtempSync(join(tmpdir(), 'inbox-start-'));
    dir = stubs;
    for (const [name, text] of [
      ['tailscale', TAILSCALE_STUB],
      ['plannotator', PLANNOTATOR_STUB],
    ]) {
      writeFileSync(join(stubs, name), text);
      chmodSync(join(stubs, name), 0o755);
    }
    const log = join(stubs, 'plannotator.log');
    writeFileSync(log, '');
    const run = spawnSync('sh', [fromRoot(INBOX_SCRIPT)], {
      env: {
        ...process.env,
        PATH: `${stubs}:${process.env.PATH}`,
        STUB_TAILSCALE: state,
        STUB_LOG: log,
      },
      encoding: 'utf8',
      timeout: 30_000,
    });
    const inboxCalls = readFileSync(log, 'utf8')
      .split('\n')
      .filter((line) => /^inbox\b/.test(line));
    return { status: run.status, inboxCalls };
  }

  it('is what postStartCommand runs', () => {
    const command = devcontainerSetting('postStartCommand');

    // Precondition: the command was read.
    expect(command).toMatch(/\S/);

    expect(command).toContain(INBOX_SCRIPT);
  });

  it('serves the Inbox over Tailscale once the container is signed in', () => {
    const { status, inboxCalls } = startInbox('running');

    expect(status).toBe(0);
    expect(inboxCalls).toHaveLength(1);
    expect(inboxCalls[0]?.split(/\s+/)).toContain('--tailscale');
  });

  it.each(['logged-out', 'no-daemon'] as const)(
    'starts the Inbox on loopback alone when Tailscale is %s',
    (state) => {
      const { status, inboxCalls } = startInbox(state);

      // The Inbox still starts, so the container works without Tailscale.
      expect(status).toBe(0);
      expect(inboxCalls).toHaveLength(1);
      expect(inboxCalls[0]?.split(/\s+/)).not.toContain('--tailscale');
    },
  );
});
