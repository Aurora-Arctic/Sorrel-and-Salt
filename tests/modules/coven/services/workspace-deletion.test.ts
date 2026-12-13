import { describe, expect, it } from 'vitest';
import { findWorkspaceRole } from '@/db/repository';
import { Forbidden } from '@/lib/errors';
import {
  DEMO_COVEN_NOT_DELETED,
  assertMembership,
  deleteWorkspace,
  membershipsOf,
} from '@/modules/coven';
import { A, B, C, D, asUser } from '../../../support/as-user';
import { sql, useRawClient } from '../../../support/db/probe-tables';
import { insertWorkspace } from '../../../support/db/insert-workspace';

useRawClient();

describe('deleteWorkspace', () => {
  it('soft-deletes the workspace row, stamped from the session, and nothing else', async () => {
    const covenId = await insertWorkspace(sql, 'Fixture Deletion Coven', [
      [A.id, 'owner'],
      [B.id, 'member'],
    ]);

    await deleteWorkspace(asUser(A), covenId);

    const [row] = await sql`select deleted_at, deleted_by from workspaces where id = ${covenId}`;
    expect(row?.deleted_at).toBeInstanceOf(Date);
    expect(row?.deleted_by).toBe(A.id);
    const members = await sql`
      select user_id, deleted_at from workspace_members where workspace_id = ${covenId}`;
    expect(members).toHaveLength(2);
    expect(members.every((member) => member.deleted_at === null)).toBe(true);
  });

  it('refuses a member or a viewer, who do belong to the coven', async () => {
    const covenId = await insertWorkspace(sql, 'Fixture Deletion Refusal Coven', [
      [A.id, 'owner'],
      [B.id, 'member'],
      [C.id, 'viewer'],
    ]);
    // Why the refusal is the permission's: each caller holds a live membership.
    await expect(findWorkspaceRole(B.id, covenId)).resolves.toBe('member');
    await expect(findWorkspaceRole(C.id, covenId)).resolves.toBe('viewer');

    await expect(deleteWorkspace(asUser(B), covenId)).rejects.toThrow(Forbidden);
    await expect(deleteWorkspace(asUser(C), covenId)).rejects.toThrow(Forbidden);

    const [row] = await sql`select deleted_at from workspaces where id = ${covenId}`;
    expect(row?.deleted_at).toBeNull();
  });

  it('refuses a stranger and an id that names no workspace, by direct id', async () => {
    const covenId = await insertWorkspace(sql, 'Fixture Deletion Stranger Coven', [
      [A.id, 'owner'],
    ]);

    await expect(deleteWorkspace(asUser(D), covenId)).rejects.toThrow(Forbidden);
    await expect(deleteWorkspace(asUser(A), 'not-an-id')).rejects.toThrow(Forbidden);

    const [row] = await sql`select deleted_at from workspaces where id = ${covenId}`;
    expect(row?.deleted_at).toBeNull();
  });

  it('takes every member out at once, other owners included, leaving their rows live', async () => {
    const covenId = await insertWorkspace(sql, 'Fixture Deletion Access Coven', [
      [A.id, 'owner'],
      [D.id, 'owner'],
      [B.id, 'member'],
      [C.id, 'viewer'],
    ]);
    for (const user of [A, D, B, C]) {
      // Why the loss below is the deletion's: each holds a proof beforehand.
      await expect(
        assertMembership(asUser(user), covenId, { workspace: ['read'] }),
      ).resolves.toBeTruthy();
    }

    await deleteWorkspace(asUser(A), covenId);

    for (const user of [A, D, B, C]) {
      await expect(
        assertMembership(asUser(user), covenId, { workspace: ['read'] }),
      ).rejects.toThrow(Forbidden);
      const [held] = await membershipsOf(asUser(user), [user.id]);
      expect(held).not.toBeInstanceOf(Forbidden);
      expect((held as { workspaceId: string }[]).map((m) => m.workspaceId)).not.toContain(covenId);
    }
  });

  it('refuses a second delete of the same workspace', async () => {
    const covenId = await insertWorkspace(sql, 'Fixture Deletion Twice Coven', [[A.id, 'owner']]);
    await deleteWorkspace(asUser(A), covenId);

    await expect(deleteWorkspace(asUser(A), covenId)).rejects.toThrow(Forbidden);
  });
  it('refuses the demo coven to an owner who holds the delete permission, and still deletes an ordinary one', async () => {
    const demoId = await insertWorkspace(sql, 'Fixture Demo Deletion Coven', [[A.id, 'owner']]);
    await sql`update workspaces set demo = true where id = ${demoId}`;
    const ordinaryId = await insertWorkspace(sql, 'Fixture Ordinary Deletion Coven', [
      [A.id, 'owner'],
    ]);
    // Why the refusal is the demo rule's: A holds the delete permission in both.
    await expect(
      assertMembership(asUser(A), demoId, { workspace: ['delete'] }),
    ).resolves.toBeTruthy();
    await expect(
      assertMembership(asUser(A), ordinaryId, { workspace: ['delete'] }),
    ).resolves.toBeTruthy();

    await expect(deleteWorkspace(asUser(A), demoId)).rejects.toThrow(DEMO_COVEN_NOT_DELETED);
    const [kept] = await sql`select deleted_at from workspaces where id = ${demoId}`;
    expect(kept?.deleted_at).toBeNull();

    await deleteWorkspace(asUser(A), ordinaryId);
    const [gone] = await sql`select deleted_at from workspaces where id = ${ordinaryId}`;
    expect(gone?.deleted_at).toBeInstanceOf(Date);
  });
});
