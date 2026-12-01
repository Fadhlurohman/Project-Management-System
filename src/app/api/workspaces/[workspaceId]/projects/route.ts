import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { getWorkspaceMembership, hasWorkspaceRole } from '@/lib/auth/workspace-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import {
  createProjectSchema,
  listProjectsQuerySchema,
} from '@/lib/validations/project';
import { handleZodError, jsonCreated, jsonError, jsonOk } from '@/lib/api-response';

type RouteContext = {
  params: Promise<{ workspaceId: string }>;
};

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
  const parsedQuery = listProjectsQuerySchema.safeParse(rawQuery);
  if (!parsedQuery.success) {
    return handleZodError(parsedQuery.error);
  }

  const { page, limit, search, status, sortBy, sortOrder } = parsedQuery.data;
  const offset = (page - 1) * limit;

  try {
    const membership = await getWorkspaceMembership(workspaceId, currentUser.id);
    if (!membership) {
      return jsonError('FORBIDDEN', 'You do not have access to this workspace', 403);
    }

    let baseQuery = db.orm.public.Project.where({ workspaceId });

    // Workspace MEMBERs only see projects they are assigned to.
    if (membership.role === 'MEMBER') {
      baseQuery = baseQuery.where((p) =>
        p.members.some((m) => m.userId.eq(currentUser.id)),
      );
    }

    if (status) {
      baseQuery = baseQuery.where({ status });
    }

    if (search) {
      baseQuery = baseQuery.where((p) => p.name.ilike(`%${search}%`));
    }

    const total = await baseQuery.aggregate((agg) => ({
      count: agg.count(),
    }));

    const rows = await baseQuery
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
      .include('createdBy', (u) => u.select('id', 'name', 'email'))
      .include('members', (m) => m.select('id', 'userId'))
      .include('tasks', (t) => t.select('id', 'status'))
      .orderBy((p) => {
        const field = p[sortBy];
        return sortOrder === 'asc' ? field.asc() : field.desc();
      })
      .limit(limit)
      .offset(offset)
      .all();

    const projects = rows.map((p) => ({
      id: p.id,
      workspaceId: p.workspaceId,
      name: p.name,
      description: p.description,
      status: p.status,
      startDate: p.startDate,
      dueDate: p.dueDate,
      createdById: p.createdById,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      createdBy: p.createdBy,
      memberCount: p.members.length,
      taskCount: p.tasks.length,
    }));

    return jsonOk({
      projects,
      pagination: {
        page,
        limit,
        total: total.count,
        totalPages: Math.ceil(total.count / limit),
      },
    });
  } catch (err) {
    console.error('List workspace projects error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to fetch projects', 500);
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

  if (!hasWorkspaceRole(membership.role, ['ADMIN', 'PROJECT_MANAGER'])) {
    return jsonError(
      'FORBIDDEN',
      'Only workspace admins or project managers can create projects',
      403,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('INVALID_JSON', 'Invalid JSON request body', 400);
  }

  const parsed = createProjectSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { name, description, status, startDate, dueDate } = parsed.data;

  try {
    const created = await db.transaction(async (tx) => {
      const project = await tx.orm.public.Project.select(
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
      ).create({
        workspaceId,
        name,
        description: description ?? null,
        status,
        startDate: startDate ?? null,
        dueDate: dueDate ?? null,
        createdById: currentUser.id,
      });

      await tx.orm.public.ProjectMember.create({
        projectId: project.id,
        userId: currentUser.id,
      });

      await tx.orm.public.ActivityLog.create({
        workspaceId,
        userId: currentUser.id,
        action: 'PROJECT_CREATED',
        entityType: 'PROJECT',
        entityId: project.id,
        description: `Created project "${project.name}"`,
      });

      return project;
    });

    return jsonCreated({
      project: {
        ...created,
        createdBy: {
          id: currentUser.id,
          name: currentUser.name,
          email: currentUser.email,
        },
        memberCount: 1,
        taskCount: 0,
      },
    });
  } catch (err) {
    console.error('Create project error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to create project', 500);
  }
}
