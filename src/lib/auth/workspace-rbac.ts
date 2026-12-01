import { db } from '@/lib/prisma';
import type { WorkspaceRole } from '@/lib/validations/workspace';

export type WorkspaceMembership = {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  joinedAt: Date;
};

/**
 * Look up a user's membership in a workspace. Returns null if the user is not a member.
 */
export async function getWorkspaceMembership(
  workspaceId: string,
  userId: string,
): Promise<WorkspaceMembership | null> {
  const membership = await db.orm.public.WorkspaceMember.select(
    'id',
    'workspaceId',
    'userId',
    'role',
    'joinedAt',
  )
    .where({ workspaceId, userId })
    .first();

  return membership ?? null;
}

/**
 * Check whether a role satisfies one of the allowed workspace roles.
 */
export function hasWorkspaceRole(
  role: WorkspaceRole,
  allowedRoles: readonly WorkspaceRole[],
): boolean {
  return allowedRoles.includes(role);
}
