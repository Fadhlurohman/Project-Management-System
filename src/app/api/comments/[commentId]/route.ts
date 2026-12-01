import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { getTaskWithAccess } from '@/lib/auth/task-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { jsonError, jsonOk } from '@/lib/api-response';

type RouteContext = {
  params: Promise<{ commentId: string }>;
};

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { commentId } = await context.params;
  if (!uuidParamSchema.safeParse(commentId).success) {
    return jsonError('INVALID_ID', 'Invalid comment ID', 400);
  }

  try {
    const comment = await db.orm.public.Comment.select('id', 'taskId', 'userId')
      .where({ id: commentId })
      .first();

    if (!comment) {
      return jsonError('NOT_FOUND', 'Comment not found', 404);
    }

    const access = await getTaskWithAccess(comment.taskId, currentUser.id);
    if (access.status === 'NOT_FOUND') {
      return jsonError('NOT_FOUND', 'Task not found', 404);
    }
    if (access.status === 'FORBIDDEN') {
      return jsonError('FORBIDDEN', access.reason, 403);
    }

    const canDelete = comment.userId === currentUser.id || access.canManageTask;
    if (!canDelete) {
      return jsonError(
        'FORBIDDEN',
        'You can only delete your own comments unless you manage this project',
        403,
      );
    }

    await db.transaction(async (tx) => {
      await tx.orm.public.Comment.where({ id: commentId }).select('id').delete();

      await tx.orm.public.ActivityLog.create({
        workspaceId: access.projectAccess.project.workspaceId,
        userId: currentUser.id,
        action: 'COMMENT_DELETED',
        entityType: 'COMMENT',
        entityId: commentId,
        description: `Deleted a comment on task "${access.task.title}"`,
      });
    });

    return jsonOk({ message: 'Comment deleted successfully' });
  } catch (err) {
    console.error('Delete comment error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to delete comment', 500);
  }
}
