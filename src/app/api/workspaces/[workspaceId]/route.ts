import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { getWorkspaceMembership, hasWorkspaceRole } from '@/lib/auth/workspace-rbac';
import { updateWorkspaceSchema, uuidParamSchema } from '@/lib/validations/workspace';
import { handleZodError, jsonError, jsonOk } from '@/lib/api-response';

type RouteContext = {
  params: Promise<{ workspaceId: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { workspaceId } = await context.params;
  if (!uuidParamSchema.safeParse(workspaceId).success) {
    return jsonError('INVALID_ID', 'Invalid workspace ID', 400);
  }

  try {
    const membership = await getWorkspaceMembership(workspaceId, currentUser.id);
    if (!membership) {
      return jsonError('FORBIDDEN', 'You do not have access to this workspace', 403);
    }

    const workspace = await db.orm.public.Workspace.select(
      'id',
      'name',
      'description',
      'createdAt',
      'updatedAt',
    )
      .where({ id: workspaceId })
      .first();

    if (!workspace) {
      return jsonError('NOT_FOUND', 'Workspace not found', 404);
    }

    return jsonOk({
      workspace: {
        ...workspace,
        role: membership.role,
      },
    });
  } catch (err) {
    console.error('Get workspace error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to fetch workspace', 500);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { workspaceId } = await context.params;
  if (!uuidParamSchema.safeParse(workspaceId).success) {
    return jsonError('INVALID_ID', 'Invalid workspace ID', 400);
  }

  const membership = await getWorkspaceMembership(workspaceId, currentUser.id);
  if (!membership) {
    return jsonError('FORBIDDEN', 'You do not have access to this workspace', 403);
  }

  if (!hasWorkspaceRole(membership.role, ['ADMIN'])) {
    return jsonError('FORBIDDEN', 'Only workspace admins can update workspace settings', 403);
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('INVALID_JSON', 'Invalid JSON request body', 400);
  }

  const parsed = updateWorkspaceSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { name, description } = parsed.data;

  try {
    const updated = await db.transaction(async (tx) => {
      const workspace = await tx.orm.public.Workspace.where({ id: workspaceId })
        .select('id', 'name', 'description', 'createdAt', 'updatedAt')
        .update({
          ...(name !== undefined ? { name } : {}),
          ...(description !== undefined ? { description } : {}),
        });

      if (!workspace) {
        return null;
      }

      await tx.orm.public.ActivityLog.create({
        workspaceId: workspace.id,
        userId: currentUser.id,
        action: 'WORKSPACE_UPDATED',
        entityType: 'WORKSPACE',
        entityId: workspace.id,
        description: `Updated workspace "${workspace.name}"`,
      });

      return workspace;
    });

    if (!updated) {
      return jsonError('NOT_FOUND', 'Workspace not found', 404);
    }

    return jsonOk({
      workspace: {
        ...updated,
        role: membership.role,
      },
    });
  } catch (err) {
    console.error('Update workspace error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to update workspace', 500);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { workspaceId } = await context.params;
  if (!uuidParamSchema.safeParse(workspaceId).success) {
    return jsonError('INVALID_ID', 'Invalid workspace ID', 400);
  }

  try {
    const membership = await getWorkspaceMembership(workspaceId, currentUser.id);
    if (!membership) {
      return jsonError('FORBIDDEN', 'You do not have access to this workspace', 403);
    }

    if (!hasWorkspaceRole(membership.role, ['ADMIN'])) {
      return jsonError('FORBIDDEN', 'Only workspace admins can delete a workspace', 403);
    }

    const deleted = await db.orm.public.Workspace.where({ id: workspaceId })
      .select('id')
      .delete();

    if (!deleted) {
      return jsonError('NOT_FOUND', 'Workspace not found', 404);
    }

    return jsonOk({ message: 'Workspace deleted successfully' });
  } catch (err) {
    console.error('Delete workspace error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to delete workspace', 500);
  }
}
