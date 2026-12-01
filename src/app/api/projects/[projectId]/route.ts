import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { getProjectWithAccess } from '@/lib/auth/project-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { updateProjectSchema } from '@/lib/validations/project';
import { handleZodError, jsonError, jsonOk } from '@/lib/api-response';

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

    const detailed = await db.orm.public.Project.select(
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
      .include('workspace', (w) => w.select('id', 'name'))
      .include('createdBy', (u) => u.select('id', 'name', 'email'))
      .include('members', (m) =>
        m
          .select('id', 'projectId', 'userId', 'joinedAt')
          .include('user', (u) => u.select('id', 'name', 'email'))
          .orderBy((pm) => pm.joinedAt.asc()),
      )
      .include('tasks', (t) => t.select('id', 'status'))
      .first();

    if (!detailed) {
      return jsonError('NOT_FOUND', 'Project not found', 404);
    }

    return jsonOk({
      project: {
        id: detailed.id,
        workspaceId: detailed.workspaceId,
        name: detailed.name,
        description: detailed.description,
        status: detailed.status,
        startDate: detailed.startDate,
        dueDate: detailed.dueDate,
        createdById: detailed.createdById,
        createdAt: detailed.createdAt,
        updatedAt: detailed.updatedAt,
        workspace: detailed.workspace,
        createdBy: detailed.createdBy,
        members: detailed.members,
        taskCount: detailed.tasks.length,
      },
      role: access.workspaceMembership.role,
      canManage: access.canManage,
    });
  } catch (err) {
    console.error('Get project error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to fetch project', 500);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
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
      'Only workspace admins or project managers can update projects',
      403,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('INVALID_JSON', 'Invalid JSON request body', 400);
  }

  const parsed = updateProjectSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { name, description, status, startDate, dueDate } = parsed.data;

  const effectiveStartDate =
    startDate !== undefined ? startDate : access.project.startDate;
  const effectiveDueDate =
    dueDate !== undefined ? dueDate : access.project.dueDate;

  if (
    effectiveStartDate &&
    effectiveDueDate &&
    effectiveDueDate.getTime() < effectiveStartDate.getTime()
  ) {
    return jsonError('VALIDATION_ERROR', 'Invalid request payload', 400, {
      dueDate: ['Due date must be on or after start date'],
    });
  }

  try {
    const updated = await db.transaction(async (tx) => {
      const project = await tx.orm.public.Project.where({ id: projectId })
        .select(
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
        .update({
          ...(name !== undefined ? { name } : {}),
          ...(description !== undefined ? { description } : {}),
          ...(status !== undefined ? { status } : {}),
          ...(startDate !== undefined ? { startDate } : {}),
          ...(dueDate !== undefined ? { dueDate } : {}),
        });

      if (!project) {
        return null;
      }

      await tx.orm.public.ActivityLog.create({
        workspaceId: access.project.workspaceId,
        userId: currentUser.id,
        action: 'PROJECT_UPDATED',
        entityType: 'PROJECT',
        entityId: project.id,
        description: `Updated project "${project.name}"`,
      });

      return project;
    });

    if (!updated) {
      return jsonError('NOT_FOUND', 'Project not found', 404);
    }

    return jsonOk({ project: updated });
  } catch (err) {
    console.error('Update project error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to update project', 500);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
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
    if (!access.canManage) {
      return jsonError(
        'FORBIDDEN',
        'Only workspace admins or project managers can delete projects',
        403,
      );
    }

    const deleted = await db.transaction(async (tx) => {
      const removed = await tx.orm.public.Project.where({ id: projectId })
        .select('id', 'name')
        .delete();

      if (!removed) {
        return null;
      }

      await tx.orm.public.ActivityLog.create({
        workspaceId: access.project.workspaceId,
        userId: currentUser.id,
        action: 'PROJECT_DELETED',
        entityType: 'PROJECT',
        entityId: projectId,
        description: `Deleted project "${access.project.name}"`,
      });

      return removed;
    });

    if (!deleted) {
      return jsonError('NOT_FOUND', 'Project not found', 404);
    }

    return jsonOk({ message: 'Project deleted successfully' });
  } catch (err) {
    console.error('Delete project error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to delete project', 500);
  }
}
