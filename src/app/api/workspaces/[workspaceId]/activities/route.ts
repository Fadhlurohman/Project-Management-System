import { NextRequest } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { getWorkspaceMembership } from '@/lib/auth/workspace-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { handleZodError, jsonError, jsonOk } from '@/lib/api-response';

type RouteContext = {
  params: Promise<{ workspaceId: string }>;
};

const listActivitiesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  entityType: z.string().trim().max(50).optional(),
});

export async function GET(request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { workspaceId } = await context.params;
  if (!uuidParamSchema.safeParse(workspaceId).success) {
    return jsonError('INVALID_ID', 'Invalid workspace ID', 400);
  }

  const rawQuery = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsedQuery = listActivitiesQuerySchema.safeParse(rawQuery);
  if (!parsedQuery.success) {
    return handleZodError(parsedQuery.error);
  }

  const { page, limit, entityType } = parsedQuery.data;
  const offset = (page - 1) * limit;

  try {
    const membership = await getWorkspaceMembership(workspaceId, currentUser.id);
    if (!membership) {
      return jsonError('FORBIDDEN', 'You do not have access to this workspace', 403);
    }

    let baseQuery = db.orm.public.ActivityLog.where({ workspaceId });
    if (entityType) {
      baseQuery = baseQuery.where({ entityType });
    }

    const total = await baseQuery.aggregate((agg) => ({
      count: agg.count(),
    }));

    const activities = await baseQuery
      .select(
        'id',
        'workspaceId',
        'userId',
        'action',
        'entityType',
        'entityId',
        'description',
        'createdAt',
      )
      .include('user', (u) => u.select('id', 'name', 'email'))
      .orderBy((a) => a.createdAt.desc())
      .limit(limit)
      .offset(offset)
      .all();

    return jsonOk({
      activities,
      pagination: {
        page,
        limit,
        total: total.count,
        totalPages: Math.ceil(total.count / limit),
      },
    });
  } catch (err) {
    console.error('List workspace activities error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to fetch activity logs', 500);
  }
}
