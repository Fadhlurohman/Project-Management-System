import { NextRequest } from 'next/server';
import { getCurrentUser } from '@/lib/auth/dal';
import { getWorkspaceMembership } from '@/lib/auth/workspace-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { getWorkspaceDashboardSummary } from '@/lib/dashboard/workspace-summary';
import { jsonError, jsonOk } from '@/lib/api-response';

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

    const summary = await getWorkspaceDashboardSummary(
      workspaceId,
      currentUser.id,
      membership.role,
    );

    return jsonOk({
      workspaceId,
      role: membership.role,
      ...summary,
    });
  } catch (err) {
    console.error('Get workspace dashboard error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to load dashboard data', 500);
  }
}
