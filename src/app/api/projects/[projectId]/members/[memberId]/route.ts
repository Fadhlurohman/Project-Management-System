import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { getProjectWithAccess } from '@/lib/auth/project-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { jsonError, jsonOk } from '@/lib/api-response';

type RouteContext = {
  params: Promise<{ projectId: string; memberId: string }>;
};

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { projectId, memberId } = await context.params;
  if (
    !uuidParamSchema.safeParse(projectId).success ||
    !uuidParamSchema.safeParse(memberId).success
  ) {
    return jsonError('INVALID_ID', 'Invalid project or member ID', 400);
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
        'Only workspace admins or project managers can remove project members',
        403,
      );
    }

    const targetMember = await db.orm.public.ProjectMember.select(
      'id',
      'projectId',
      'userId',
    )
      .where({ id: memberId, projectId })
      .include('user', (u) => u.select('id', 'name', 'email'))
      .first();

    if (!targetMember) {
      return jsonError('NOT_FOUND', 'Project member not found', 404);
    }

    await db.transaction(async (tx) => {
      await tx.orm.public.ProjectMember.where({ id: memberId, projectId })
        .select('id')
        .delete();

      await tx.orm.public.ActivityLog.create({
        workspaceId: access.project.workspaceId,
        userId: currentUser.id,
        action: 'PROJECT_MEMBER_REMOVED',
        entityType: 'PROJECT_MEMBER',
        entityId: memberId,
        description: `Removed ${targetMember.user?.name ?? targetMember.userId} from project "${access.project.name}"`,
      });
    });

    return jsonOk({ message: 'Project member removed successfully' });
  } catch (err) {
    console.error('Remove project member error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to remove project member', 500);
  }
}
