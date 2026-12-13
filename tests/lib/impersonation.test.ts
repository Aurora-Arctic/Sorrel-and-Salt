import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAuthTables } from 'better-auth/db';
import { IMPERSONATION_PATHS, impersonationEnabled } from '@/lib/impersonation';
import { warmImport } from '../support/warm-import';
import { ORIGIN } from '../support/constants';

warmImport(() => import('@/lib/auth'));

// Better Auth's `admin` plugin is registered for impersonation alone, and only where both hold:
// the flag is set and the deploy target is not production. Elsewhere it is never constructed, so
// its endpoints are absent rather than refusing (claude-docs/auth/impersonation.md).

afterEach(() => {
  vi.unstubAllEnvs();
});

// On only where the environment is positively one it serves: Vercel's staging and previews (`VERCEL_ENV=preview`), a local
// machine (`vercel dev`, or `next dev` off Vercel) and a test run. Anywhere else, an environment it cannot name included, it is off.
describe('impersonationEnabled', () => {
  it.each([
    { flag: 'true', target: 'preview', node: 'production', enabled: true },
    { flag: 'true', target: 'development', node: 'development', enabled: true },
    { flag: 'true', target: undefined, node: 'development', enabled: true },
    { flag: 'true', target: undefined, node: 'test', enabled: true },
    { flag: 'true', target: 'production', node: 'production', enabled: false },
    { flag: 'true', target: 'production', node: 'test', enabled: false },
    { flag: 'true', target: undefined, node: 'production', enabled: false },
    { flag: 'true', target: undefined, node: undefined, enabled: false },
    { flag: 'true', target: 'qa', node: 'production', enabled: false },
    { flag: 'true', target: '', node: '', enabled: false },
    { flag: undefined, target: 'preview', node: 'production', enabled: false },
    { flag: '', target: 'preview', node: 'production', enabled: false },
    { flag: 'false', target: undefined, node: 'test', enabled: false },
  ])(
    'flag $flag at VERCEL_ENV=$target, NODE_ENV=$node is $enabled',
    ({ flag, target, node, enabled }) => {
      expect(
        impersonationEnabled({ ENABLE_IMPERSONATION: flag, VERCEL_ENV: target, NODE_ENV: node }),
      ).toBe(enabled);
    },
  );
});

async function authUnder(flag: string, target: string) {
  vi.stubEnv('ENABLE_IMPERSONATION', flag);
  vi.stubEnv('VERCEL_ENV', target);
  vi.resetModules();
  return (await import('@/lib/auth')).auth;
}

function mountedAdminPaths(auth: Awaited<ReturnType<typeof authUnder>>): string[] {
  return Object.values(auth.api as Record<string, { path?: string }>)
    .map((endpoint) => endpoint.path)
    .filter((path): path is string => typeof path === 'string' && path.startsWith('/admin/'))
    .sort();
}

async function statusOf(auth: Awaited<ReturnType<typeof authUnder>>, path: string) {
  const response = await auth.handler(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ userId: '00000000-0000-0000-0000-00000000000b' }),
    }),
  );
  return response.status;
}

describe('registration', () => {
  it('mounts exactly the two impersonation endpoints where it is on', async () => {
    const auth = await authUnder('true', 'preview');

    // The allowlist, compared by name: an endpoint a Better Auth upgrade adds
    // fails here rather than going through unnoticed.
    expect(mountedAdminPaths(auth)).toEqual([...IMPERSONATION_PATHS].sort());
    expect(await statusOf(auth, '/admin/impersonate-user')).toBe(401);
  });

  it('mounts nothing under /admin where it is off: the endpoints are absent', async () => {
    const auth = await authUnder('true', 'production');

    expect(auth.options.plugins?.map(({ id }) => id)).not.toContain('admin');
    expect(mountedAdminPaths(auth)).toEqual([]);
    for (const path of IMPERSONATION_PATHS) {
      expect(await statusOf(auth, path)).toBe(404);
    }
  });

  it('leaves set-role, remove-user and the ban endpoints unmounted where impersonation is on', async () => {
    const auth = await authUnder('true', 'preview');

    // set-role would grant admin outside withAudit and the privilege ledger.
    for (const path of [
      '/admin/set-role',
      '/admin/remove-user',
      '/admin/ban-user',
      '/admin/unban-user',
      '/admin/create-user',
      '/admin/update-user',
      '/admin/list-users',
    ]) {
      expect(await statusOf(auth, path), path).toBe(404);
    }
  });

  it('adds sessions.impersonatedBy and declines the three ban columns', async () => {
    const auth = await authUnder('true', 'preview');
    const tables = getAuthTables(auth.options);

    expect(Object.keys(tables.session.fields)).toContain('impersonatedBy');
    for (const field of ['banned', 'banReason', 'banExpires']) {
      expect(Object.keys(tables.user.fields)).not.toContain(field);
    }
  });
});
