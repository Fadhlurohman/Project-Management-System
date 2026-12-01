import { db } from '@/lib/prisma';
import {
  getWorkspaceMembership,
  hasWorkspaceRole,
  type WorkspaceMembership,
} from '@/lib/auth/workspace-rbac';
import type { ProjectStatus } from '@/lib/validations/project';

export type ProjectRecord = {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  startDate: Date | null;
  dueDate: Date | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
};

export type ProjectMembership = {
  id: string;
  projectId: string;
  userId: string;
  joinedAt: Date;
};

export type ProjectAccessResult =
  | { status: 'NOT_FOUND' }
  | { status: 'FORBIDDEN'; reason: string }
  | {
      status: 'OK';
      project: ProjectRecord;
      workspaceMembership: WorkspaceMembership;
      projectMembership: ProjectMembership | null;
      canManage: boolean;
    };

/**
 * Verify whether a user can view (and optionally manage) a project.
 * - Workspace ADMIN and PROJECT_MANAGER can view and manage all projects in their workspace.
 * - Workspace MEMBER can only view projects they belong to via ProjectMember.
 */
export async function getProjectWithAccess(
  projectId: string,
  userId: string,
): Promise<ProjectAccessResult> {
  const project = await db.orm.public.Project.select(
    'id',
    'workspaceId',
    'name',
    'description',
    'status',
    'startDate',
    'dueDate',
    'createdById',
    'createdAt',
    'updatedAt',
  )
    .where({ id: projectId })
    .first();

  if (!project) {
    return { status: 'NOT_FOUND' };
  }

  const workspaceMembership = await getWorkspaceMembership(project.workspaceId, userId);
  if (!workspaceMembership) {
    return {
      status: 'FORBIDDEN',
      reason: 'You do not have access to this workspace',
    };
  }

  const projectMembership = await db.orm.public.ProjectMember.select(
    'id',
    'projectId',
    'userId',
    'joinedAt',
  )
    .where({ projectId: project.id, userId })
    .first();

  const canManage = hasWorkspaceRole(workspaceMembership.role, ['ADMIN', 'PROJECT_MANAGER']);
  if (!canManage && !projectMembership) {
    return {
      status: 'FORBIDDEN',
      reason: 'You are not a member of this project',
    };
  }

  return {
    status: 'OK',
    project,
    workspaceMembership,
    projectMembership: projectMembership ?? null,
    canManage,
  };
}
