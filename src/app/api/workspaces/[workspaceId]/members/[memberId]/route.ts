import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { getWorkspaceMembership, hasWorkspaceRole } from '@/lib/auth/workspace-rbac';
import { updateWorkspaceMemberRoleSchema, uuidParamSchema } from '@/lib/validations/workspace';
import { handleZodError, jsonError, jsonOk } from '@/lib/api-response';

type RouteContext = {
  params: Promise<{ workspaceId: string; memberId: string }>;
};

export async function PATCH(request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { workspaceId, memberId } = await context.params;
  if (
    !uuidParamSchema.safeParse(workspaceId).success ||
    !uuidParamSchema.safeParse(memberId).success
  ) {
    return jsonError('INVALID_ID', 'Invalid workspace or member ID', 400);
  }

  const membership = await getWorkspaceMembership(workspaceId, currentUser.id);
  if (!membership) {
    return jsonError('FORBIDDEN', 'You do not have access to this workspace', 403);
  }

  if (!hasWorkspaceRole(membership.role, ['ADMIN'])) {
    return jsonError('FORBIDDEN', 'Only workspace admins can update member roles', 403);
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('INVALID_JSON', 'Invalid JSON request body', 400);
  }

  const parsed = updateWorkspaceMemberRoleSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { role } = parsed.data;

  try {
    const targetMember = await db.orm.public.WorkspaceMember.select(
      'id',
      'workspaceId',
      'userId',
      'role',
    )
      .where({ id: memberId, workspaceId })
      .include('user', (u) => u.select('id', 'name', 'email'))
      .first();

    if (!targetMember) {
      return jsonError('NOT_FOUND', 'Workspace member not found', 404);
    }

    if (targetMember.role === 'ADMIN' && role !== 'ADMIN') {
      const adminAgg = await db.orm.public.WorkspaceMember.where({
        workspaceId,
        role: 'ADMIN',
      }).aggregate((agg) => ({ count: agg.count() }));

      if (adminAgg.count <= 1) {
        return jsonError('LAST_ADMIN', 'Workspace must have at least one admin', 400);
      }
    }

    const updatedMember = await db.transaction(async (tx) => {
      const updated = await tx.orm.public.WorkspaceMember.where({
        id: memberId,
        workspaceId,
      })
        .select('id', 'workspaceId', 'userId', 'role', 'joinedAt')
        .update({ role });

      if (!updated) {
        return null;
      }

      await tx.orm.public.ActivityLog.create({
        workspaceId,
        userId: currentUser.id,
        action: 'MEMBER_ROLE_UPDATED',
        entityType: 'WORKSPACE_MEMBER',
        entityId: updated.id,
        description: `Changed ${targetMember.user?.name ?? targetMember.userId}'s role from ${targetMember.role} to ${role}`,
      });

      return updated;
    });

    if (!updatedMember) {
      return jsonError('NOT_FOUND', 'Workspace member not found', 404);
    }

    return jsonOk({
      member: {
        ...updatedMember,
        user: targetMember.user,
      },
    });
  } catch (err) {
    console.error('Update workspace member role error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to update member role', 500);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { workspaceId, memberId } = await context.params;
  if (
    !uuidParamSchema.safeParse(workspaceId).success ||
    !uuidParamSchema.safeParse(memberId).success
  ) {
    return jsonError('INVALID_ID', 'Invalid workspace or member ID', 400);
  }

  try {
    const membership = await getWorkspaceMembership(workspaceId, currentUser.id);
    if (!membership) {
      return jsonError('FORBIDDEN', 'You do not have access to this workspace', 403);
    }

    if (!hasWorkspaceRole(membership.role, ['ADMIN'])) {
      return jsonError('FORBIDDEN', 'Only workspace admins can remove members', 403);
    }

    const targetMember = await db.orm.public.WorkspaceMember.select(
      'id',
      'workspaceId',
      'userId',
      'role',
    )
      .where({ id: memberId, workspaceId })
      .include('user', (u) => u.select('id', 'name', 'email'))
      .first();

    if (!targetMember) {
      return jsonError('NOT_FOUND', 'Workspace member not found', 404);
    }

    if (targetMember.role === 'ADMIN') {
      const adminAgg = await db.orm.public.WorkspaceMember.where({
        workspaceId,
        role: 'ADMIN',
      }).aggregate((agg) => ({ count: agg.count() }));

      if (adminAgg.count <= 1) {
        return jsonError('LAST_ADMIN', 'Workspace must have at least one admin', 400);
      }
    }

    await db.transaction(async (tx) => {
      await tx.orm.public.WorkspaceMember.where({
        id: memberId,
        workspaceId,
      }).delete();

      await tx.orm.public.ActivityLog.create({
        workspaceId,
        userId: currentUser.id,
        action: 'MEMBER_REMOVED',
        entityType: 'WORKSPACE_MEMBER',
        entityId: targetMember.id,
        description: `Removed ${targetMember.user?.name ?? targetMember.userId} (${targetMember.user?.email ?? ''}) from workspace`,
      });
    });

    return jsonOk({ message: 'Member removed successfully' });
  } catch (err) {
    console.error('Remove workspace member error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to remove workspace member', 500);
  }
}
