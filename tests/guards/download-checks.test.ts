import { readFileSync } from 'node:fs';
import { describe, expect, inject, it } from 'vitest';

// The image build fetches its review tools from release pages, so a tampered or swapped release must
// fail the build rather than land in the container: every download goes through the Dockerfile's
// `fetch` helper, which takes the file's SHA-256 and checks it.

const SHELL_FILE =
  /^(?:Docker\/[^/]+|\.devcontainer\/[^/]+|\.github\/workflows\/[^/]+\.ya?ml|scripts\/.+\.sh|package\.json)$/;
const DOCKERFILE = /^Docker\/Dockerfile[^/]*$/;
const PIPED_INTO_SHELL = /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba|z|da)?sh\b/;
// A command line, not a package name such as `apk add curl`: the tool followed by a flag or a URL.
const DOWNLOAD = /\b(?:curl|wget)\s+(?:-|["']?(?:https?:|\$))/;
const FETCH_DEFINITION = /^\s*fetch\(\)\s*\{/;
const FETCH_CALL = /^\s*fetch\s+\S/;
const SHA256 = /\b[0-9a-f]{64}\b/;

function linesOf(files: string[]) {
  return files.flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .map((text, index) => ({ file, line: index + 1, text }))
      .filter(({ text }) => !/^\s*#/.test(text)),
  );
}

describe('downloads at image build and container create', () => {
  const files = inject('repoFiles').filter((file) => SHELL_FILE.test(file));
  const dockerLines = linesOf(files.filter((file) => DOCKERFILE.test(file)));

  it('never pipes a download into a shell', () => {
    // Precondition: the scan read the files that run shell commands.
    expect(files).toEqual(
      expect.arrayContaining(['Docker/Dockerfile.node', '.devcontainer/devcontainer.json']),
    );
    expect(linesOf(files).filter(({ text }) => PIPED_INTO_SHELL.test(text))).toEqual([]);
  });

  it('downloads in a Dockerfile only through the fetch helper', () => {
    const definitions = dockerLines.filter(({ text }) => FETCH_DEFINITION.test(text));

    // Precondition: the helper exists, so the rule below has something to hold every download to.
    expect(definitions.length).toBeGreaterThan(0);
    expect(
      dockerLines.filter(({ text }) => DOWNLOAD.test(text) && !FETCH_DEFINITION.test(text)),
    ).toEqual([]);
  });

  it('gives every fetch a pinned SHA-256', () => {
    const calls = dockerLines.filter(({ text }) => FETCH_CALL.test(text));

    // Precondition: the three glibc libraries, difftastic, Plannotator and its .sha256 file.
    expect(calls.length).toBeGreaterThanOrEqual(6);
    expect(calls.filter(({ text }) => !SHA256.test(text))).toEqual([]);
  });
});

describe('Tailscale in the devcontainer stage', () => {
  const STAGE_START = /^FROM\s+\S+\s+AS\s+devcontainer\s*$/i;
  const INSTALL = /^\s*(?:install|cp|mv|tar)\s/;
  // A binary named as the last segment of a path or word, so `/tmp/tailscale/x` is not `tailscale`.
  const binary = (name: string) => new RegExp(`(?:^|[\\s/"'])${name}(?=["']?(?:\\s|$))`, 'm');

  function devcontainerStage() {
    const lines = linesOf(['Docker/Dockerfile.node']);
    const start = lines.findIndex(({ text }) => STAGE_START.test(text));
    const after = lines.findIndex(({ text }, index) => index > start && /^FROM\s/i.test(text));
    return {
      start,
      lines: start === -1 ? [] : lines.slice(start, after === -1 ? undefined : after),
    };
  }

  it('fetches Tailscale for each architecture, each with its own SHA-256', () => {
    const { start, lines } = devcontainerStage();
    const fetches = lines.filter(({ text }) => FETCH_CALL.test(text));

    // Precondition: the stage was found, with its existing pinned fetches (OpenCode, one per architecture).
    expect(start).toBeGreaterThanOrEqual(0);
    expect(fetches.filter(({ text }) => /opencode/i.test(text))).toHaveLength(2);

    const hashes = fetches
      .filter(({ text }) => /tailscale/i.test(text))
      .map(({ text }) => SHA256.exec(text)?.[0]);
    expect(hashes).toHaveLength(2);
    expect(hashes.every((hash) => hash !== undefined)).toBe(true);
    expect(new Set(hashes).size).toBe(2);
  });

  it('installs both tailscale and tailscaled', () => {
    const installs = devcontainerStage()
      .lines.filter(({ text }) => INSTALL.test(text))
      .map(({ text }) => text)
      .join('\n');

    // Precondition: the stage's install lines were read (OpenCode's is one).
    expect(installs).toMatch(binary('opencode2'));

    expect(installs).toMatch(binary('tailscale'));
    expect(installs).toMatch(binary('tailscaled'));
  });
});
