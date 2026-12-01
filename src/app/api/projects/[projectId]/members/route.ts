import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { getProjectWithAccess } from '@/lib/auth/project-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { addProjectMemberSchema } from '@/lib/validations/project';
import { handleZodError, jsonCreated, jsonError, jsonOk } from '@/lib/api-response';

type RouteContext = {
  params: Promise<{ projectId: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { projectId } = await context.params;
  if (!uuidParamSchema.safeParse(projectId).success) {
    return jsonError('INVALID_ID', 'Invalid project ID', 400);
  }

  try {
    const access = await getProjectWithAccess(projectId, currentUser.id);
    if (access.status === 'NOT_FOUND') {
      return jsonError('NOT_FOUND', 'Project not found', 404);
    }
    if (access.status === 'FORBIDDEN') {
      return jsonError('FORBIDDEN', access.reason, 403);
    }

    const members = await db.orm.public.ProjectMember.select(
      'id',
      'projectId',
      'userId',
      'joinedAt',
    )
      .where({ projectId })
      .include('user', (u) => u.select('id', 'name', 'email'))
      .orderBy((m) => m.joinedAt.asc())
      .all();

    return jsonOk({ members });
  } catch (err) {
    console.error('List project members error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to fetch project members', 500);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { projectId } = await context.params;
  if (!uuidParamSchema.safeParse(projectId).success) {
    return jsonError('INVALID_ID', 'Invalid project ID', 400);
  }

  let access: Awaited<ReturnType<typeof getProjectWithAccess>>;
  try {
    access = await getProjectWithAccess(projectId, currentUser.id);
  } catch (err) {
    console.error('Project access check error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to verify project access', 500);
  }

  if (access.status === 'NOT_FOUND') {
    return jsonError('NOT_FOUND', 'Project not found', 404);
  }
  if (access.status === 'FORBIDDEN') {
    return jsonError('FORBIDDEN', access.reason, 403);
  }
  if (!access.canManage) {
    return jsonError(
      'FORBIDDEN',
      'Only workspace admins or project managers can add project members',
      403,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('INVALID_JSON', 'Invalid JSON request body', 400);
  }

  const parsed = addProjectMemberSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { userId } = parsed.data;

  try {
    const workspaceMember = await db.orm.public.WorkspaceMember.select('id', 'userId', 'role')
      .where({ workspaceId: access.project.workspaceId, userId })
      .include('user', (u) => u.select('id', 'name', 'email'))
      .first();

    if (!workspaceMember || !workspaceMember.user) {
      return jsonError(
        'NOT_WORKSPACE_MEMBER',
        'User must be a member of the workspace before joining this project',
        400,
      );
    }

    const existing = await db.orm.public.ProjectMember.select('id')
      .where({ projectId, userId })
      .first();

    if (existing) {
      return jsonError('ALREADY_MEMBER', 'User is already a member of this project', 409);
    }

    const targetUser = workspaceMember.user;

    const createdMember = await db.transaction(async (tx) => {
      const member = await tx.orm.public.ProjectMember.select(
        'id',
        'projectId',
        'userId',
        'joinedAt',
      ).create({
        projectId,
        userId,
      });

      await tx.orm.public.ActivityLog.create({
        workspaceId: access.project.workspaceId,
        userId: currentUser.id,
        action: 'PROJECT_MEMBER_ADDED',
        entityType: 'PROJECT_MEMBER',
        entityId: member.id,
        description: `Added ${targetUser.name} to project "${access.project.name}"`,
      });

      return member;
    });

    return jsonCreated({
      member: {
        ...createdMember,
        user: targetUser,
      },
    });
  } catch (err) {
    console.error('Add project member error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to add project member', 500);
  }
}
