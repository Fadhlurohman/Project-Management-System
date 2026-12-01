import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { getTaskWithAccess } from '@/lib/auth/task-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { createCommentSchema } from '@/lib/validations/task';
import { handleZodError, jsonCreated, jsonError, jsonOk } from '@/lib/api-response';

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

    const comments = await db.orm.public.Comment.select(
      'id',
      'taskId',
      'userId',
      'content',
      'createdAt',
      'updatedAt',
    )
      .where({ taskId })
      .include('user', (u) => u.select('id', 'name', 'email'))
      .orderBy((c) => c.createdAt.asc())
      .all();

    return jsonOk({ comments });
  } catch (err) {
    console.error('List comments error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to fetch comments', 500);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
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

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('INVALID_JSON', 'Invalid JSON request body', 400);
  }

  const parsed = createCommentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { content } = parsed.data;

  try {
    const created = await db.transaction(async (tx) => {
      const comment = await tx.orm.public.Comment.select(
        'id',
        'taskId',
        'userId',
        'content',
        'createdAt',
        'updatedAt',
      ).create({
        taskId,
        userId: currentUser.id,
        content,
      });

      await tx.orm.public.ActivityLog.create({
        workspaceId: access.projectAccess.project.workspaceId,
        userId: currentUser.id,
        action: 'COMMENT_ADDED',
        entityType: 'COMMENT',
        entityId: comment.id,
        description: `Commented on task "${access.task.title}"`,
      });

      return comment;
    });

    return jsonCreated({
      comment: {
        ...created,
        user: {
          id: currentUser.id,
          name: currentUser.name,
          email: currentUser.email,
        },
      },
    });
  } catch (err) {
    console.error('Create comment error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to create comment', 500);
  }
}
