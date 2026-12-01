import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { getWorkspaceMembership, hasWorkspaceRole } from '@/lib/auth/workspace-rbac';
import { addWorkspaceMemberSchema, uuidParamSchema } from '@/lib/validations/workspace';
import { handleZodError, jsonCreated, jsonError, jsonOk } from '@/lib/api-response';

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

    const members = await db.orm.public.WorkspaceMember.select(
      'id',
      'workspaceId',
      'userId',
      'role',
      'joinedAt',
    )
      .where({ workspaceId })
      .include('user', (u) => u.select('id', 'name', 'email'))
      .orderBy((m) => m.joinedAt.asc())
      .all();

    return jsonOk({ members });
  } catch (err) {
    console.error('List workspace members error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to fetch workspace members', 500);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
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
    return jsonError('FORBIDDEN', 'Only workspace admins can add members', 403);
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('INVALID_JSON', 'Invalid JSON request body', 400);
  }

  const parsed = addWorkspaceMemberSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { email, role } = parsed.data;

  try {
    const targetUser = await db.orm.public.User.select('id', 'name', 'email')
      .where({ email })
      .first();

    if (!targetUser) {
      return jsonError('USER_NOT_FOUND', 'No user found with this email address', 404);
    }

    const existingMember = await db.orm.public.WorkspaceMember.select('id')
      .where({ workspaceId, userId: targetUser.id })
      .first();

    if (existingMember) {
      return jsonError('ALREADY_MEMBER', 'User is already a member of this workspace', 409);
    }

    const createdMember = await db.transaction(async (tx) => {
      const member = await tx.orm.public.WorkspaceMember.select(
        'id',
        'workspaceId',
        'userId',
        'role',
        'joinedAt',
      ).create({
        workspaceId,
        userId: targetUser.id,
        role,
      });

      await tx.orm.public.ActivityLog.create({
        workspaceId,
        userId: currentUser.id,
        action: 'MEMBER_ADDED',
        entityType: 'WORKSPACE_MEMBER',
        entityId: member.id,
        description: `Added ${targetUser.name} (${targetUser.email}) as ${role}`,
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
    console.error('Add workspace member error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to add workspace member', 500);
  }
}
