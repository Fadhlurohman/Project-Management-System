import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { getTaskWithAccess } from '@/lib/auth/task-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { updateTaskSchema } from '@/lib/validations/task';
import { handleZodError, jsonError, jsonOk } from '@/lib/api-response';

type RouteContext = {
  params: Promise<{ taskId: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { taskId } = await context.params;
  if (!uuidParamSchema.safeParse(taskId).success) {
    return jsonError('INVALID_ID', 'Invalid task ID', 400);
  }

  try {
    const access = await getTaskWithAccess(taskId, currentUser.id);
    if (access.status === 'NOT_FOUND') {
      return jsonError('NOT_FOUND', 'Task not found', 404);
    }
    if (access.status === 'FORBIDDEN') {
      return jsonError('FORBIDDEN', access.reason, 403);
    }

    const detailed = await db.orm.public.Task.select(
      'id',
      'projectId',
      'title',
      'description',
      'status',
      'priority',
      'assigneeId',
      'createdById',
      'dueDate',
      'createdAt',
      'updatedAt',
    )
      .where({ id: taskId })
      .include('project', (p) =>
        p
          .select('id', 'name', 'workspaceId')
          .include('workspace', (w) => w.select('id', 'name')),
      )
      .include('assignee', (u) => u.select('id', 'name', 'email'))
      .include('createdBy', (u) => u.select('id', 'name', 'email'))
      .first();

    if (!detailed) {
      return jsonError('NOT_FOUND', 'Task not found', 404);
    }

    return jsonOk({
      task: detailed,
      canManageTask: access.canManageTask,
      canUpdateStatus: access.canUpdateStatus,
    });
  } catch (err) {
    console.error('Get task error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to fetch task', 500);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { taskId } = await context.params;
  if (!uuidParamSchema.safeParse(taskId).success) {
    return jsonError('INVALID_ID', 'Invalid task ID', 400);
  }

  let access: Awaited<ReturnType<typeof getTaskWithAccess>>;
  try {
    access = await getTaskWithAccess(taskId, currentUser.id);
  } catch (err) {
    console.error('Task access check error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to verify task access', 500);
  }

  if (access.status === 'NOT_FOUND') {
    return jsonError('NOT_FOUND', 'Task not found', 404);
  }
  if (access.status === 'FORBIDDEN') {
    return jsonError('FORBIDDEN', access.reason, 403);
  }
  if (!access.canUpdateStatus) {
    return jsonError(
      'FORBIDDEN',
      'You do not have permission to update this task',
      403,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('INVALID_JSON', 'Invalid JSON request body', 400);
  }

  const parsed = updateTaskSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { title, description, status, priority, assigneeId, dueDate } = parsed.data;

  // Workspace MEMBERs who are the task assignee may only update task status.
  if (!access.canManageTask) {
    const hasRestrictedField =
      title !== undefined ||
      description !== undefined ||
      priority !== undefined ||
      assigneeId !== undefined ||
      dueDate !== undefined;

    if (hasRestrictedField) {
      return jsonError(
        'FORBIDDEN',
        'Members can only update the status of tasks assigned to them',
        403,
      );
    }
  }

  try {
    if (assigneeId !== undefined && assigneeId !== null) {
      const member = await db.orm.public.ProjectMember.select('id')
        .where({ projectId: access.task.projectId, userId: assigneeId })
        .first();

      if (!member) {
        return jsonError(
          'INVALID_ASSIGNEE',
          'Assignee must be a member of this project',
          400,
        );
      }
    }

    const updated = await db.transaction(async (tx) => {
      const task = await tx.orm.public.Task.where({ id: taskId })
        .select(
          'id',
          'projectId',
          'title',
          'description',
          'status',
          'priority',
          'assigneeId',
          'createdById',
          'dueDate',
          'createdAt',
          'updatedAt',
        )
        .update({
          ...(title !== undefined ? { title } : {}),
          ...(description !== undefined ? { description } : {}),
          ...(status !== undefined ? { status } : {}),
          ...(priority !== undefined ? { priority } : {}),
          ...(assigneeId !== undefined ? { assigneeId } : {}),
          ...(dueDate !== undefined ? { dueDate } : {}),
        });

      if (!task) {
        return null;
      }

      const statusChanged = status !== undefined && status !== access.task.status;
      await tx.orm.public.ActivityLog.create({
        workspaceId: access.projectAccess.project.workspaceId,
        userId: currentUser.id,
        action: statusChanged ? 'TASK_STATUS_CHANGED' : 'TASK_UPDATED',
        entityType: 'TASK',
        entityId: task.id,
        description: statusChanged
          ? `Changed status of "${task.title}" from ${access.task.status} to ${status}`
          : `Updated task "${task.title}"`,
      });

      return task;
    });

    if (!updated) {
      return jsonError('NOT_FOUND', 'Task not found', 404);
    }

    const assignee = updated.assigneeId
      ? await db.orm.public.User.select('id', 'name', 'email')
          .where({ id: updated.assigneeId })
          .first()
      : null;

    return jsonOk({
      task: {
        ...updated,
        assignee,
      },
    });
  } catch (err) {
    console.error('Update task error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to update task', 500);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { taskId } = await context.params;
  if (!uuidParamSchema.safeParse(taskId).success) {
    return jsonError('INVALID_ID', 'Invalid task ID', 400);
  }

  try {
    const access = await getTaskWithAccess(taskId, currentUser.id);
    if (access.status === 'NOT_FOUND') {
      return jsonError('NOT_FOUND', 'Task not found', 404);
    }
    if (access.status === 'FORBIDDEN') {
      return jsonError('FORBIDDEN', access.reason, 403);
    }
    if (!access.canManageTask) {
      return jsonError(
        'FORBIDDEN',
        'Only workspace admins or project managers can delete tasks',
        403,
      );
    }

    const deleted = await db.transaction(async (tx) => {
      const removed = await tx.orm.public.Task.where({ id: taskId })
        .select('id', 'title')
        .delete();

      if (!removed) {
        return null;
      }

      await tx.orm.public.ActivityLog.create({
        workspaceId: access.projectAccess.project.workspaceId,
        userId: currentUser.id,
        action: 'TASK_DELETED',
        entityType: 'TASK',
        entityId: taskId,
        description: `Deleted task "${access.task.title}"`,
      });

      return removed;
    });

    if (!deleted) {
      return jsonError('NOT_FOUND', 'Task not found', 404);
    }

    return jsonOk({ message: 'Task deleted successfully' });
  } catch (err) {
    console.error('Delete task error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to delete task', 500);
  }
}
