import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { readSource } from '../support/repo-scan';

// The audit runner and its browser server refuse each other at connect (HTTP 428) when their
// Playwright versions differ, before any test runs. The compose file pins the server twice, in the
// image tag and in the `playwright@` package its command runs, and nothing else moves them when the
// `@playwright/test` range moves. There is no allowlist.

const PLAYWRIGHT_IMAGE = /^mcr\.microsoft\.com\/playwright:v(\d+\.\d+\.\d+)(?:-[\w.]+)?$/;
const SERVER_PACKAGE = /^playwright@(\d+\.\d+\.\d+)$/;
const RANGE = /^[\^~]?(\d+\.\d+\.\d+)$/;

/** The plain version a `^1.2.3`, `~1.2.3` or `1.2.3` range starts at; null for any other range. */
const rangeVersion = (range: string): string | null => RANGE.exec(range)?.[1] ?? null;

/** Each Playwright version a compose file pins, as `service image|command: version`. */
function pinnedVersions(compose: string): string[] {
  const services = (parse(compose) as { services: Record<string, Record<string, unknown>> })
    .services;
  return Object.entries(services).flatMap(([name, service]) => {
    const image = typeof service.image === 'string' ? PLAYWRIGHT_IMAGE.exec(service.image) : null;
    const command = Array.isArray(service.command) ? (service.command as unknown[]) : [];
    const packages = command.flatMap((part) => {
      const match = typeof part === 'string' ? SERVER_PACKAGE.exec(part) : null;
      return match ? [`${name} command: ${match[1]}`] : [];
    });
    return image ? [`${name} image: ${image[1]}`, ...packages] : packages;
  });
}

const mismatches = (pinned: string[], version: string): string[] =>
  pinned.filter((entry) => !entry.endsWith(`: ${version}`));

describe('the audit browser server', () => {
  it('runs the Playwright version the `@playwright/test` range names', () => {
    const range = (
      JSON.parse(readSource('package.json')) as { devDependencies: Record<string, string> }
    ).devDependencies['@playwright/test'];
    const version = rangeVersion(range);
    // A range the check cannot read as one version is a failure, not a pass.
    expect(version, `@playwright/test range "${range}"`).not.toBeNull();

    const pinned = pinnedVersions(readSource('Docker/docker-compose.yaml'));
    // Precondition: the audit service pins both its image and its server package, so an empty scan cannot pass.
    expect(pinned).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^playwright-audit image: /),
        expect.stringMatching(/^playwright-audit command: /),
      ]),
    );
    expect(mismatches(pinned, version!)).toEqual([]);
  });

  it('flags an image or a server package behind the range, and passes one that matches', () => {
    const compose = (tag: string, pkg: string) => `
services:
  playwright-audit:
    image: mcr.microsoft.com/playwright:v${tag}-noble
    command: ['npx', '-y', 'playwright@${pkg}', 'run-server']
`;
    expect(mismatches(pinnedVersions(compose('1.64.0', '1.65.0')), '1.65.0')).toEqual([
      'playwright-audit image: 1.64.0',
    ]);
    expect(mismatches(pinnedVersions(compose('1.65.0', '1.64.0')), '1.65.0')).toEqual([
      'playwright-audit command: 1.64.0',
    ]);
    expect(mismatches(pinnedVersions(compose('1.65.0', '1.65.0')), '1.65.0')).toEqual([]);
    expect(rangeVersion('^1.65.0')).toBe('1.65.0');
    expect(rangeVersion('>=1.65.0 <2')).toBeNull();
  });
});
