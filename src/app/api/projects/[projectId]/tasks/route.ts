import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { getProjectWithAccess } from '@/lib/auth/project-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { createTaskSchema, listTasksQuerySchema } from '@/lib/validations/task';
import { handleZodError, jsonCreated, jsonError, jsonOk } from '@/lib/api-response';

type RouteContext = {
  params: Promise<{ projectId: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { projectId } = await context.params;
  if (!uuidParamSchema.safeParse(projectId).success) {
    return jsonError('INVALID_ID', 'Invalid project ID', 400);
  }

  const rawQuery = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsedQuery = listTasksQuerySchema.safeParse(rawQuery);
  if (!parsedQuery.success) {
    return handleZodError(parsedQuery.error);
  }

  const { page, limit, search, status, priority, assigneeId, sortBy, sortOrder } =
    parsedQuery.data;
  const offset = (page - 1) * limit;

  try {
    const access = await getProjectWithAccess(projectId, currentUser.id);
    if (access.status === 'NOT_FOUND') {
      return jsonError('NOT_FOUND', 'Project not found', 404);
    }
    if (access.status === 'FORBIDDEN') {
      return jsonError('FORBIDDEN', access.reason, 403);
    }

    let baseQuery = db.orm.public.Task.where({ projectId });

    if (status) {
      baseQuery = baseQuery.where({ status });
    }
    if (priority) {
      baseQuery = baseQuery.where({ priority });
    }
    if (assigneeId) {
      baseQuery = baseQuery.where({ assigneeId });
    }
    if (search) {
      baseQuery = baseQuery.where((t) => t.title.ilike(`%${search}%`));
    }

    const total = await baseQuery.aggregate((agg) => ({
      count: agg.count(),
    }));

    const rows = await baseQuery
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
      .include('assignee', (u) => u.select('id', 'name', 'email'))
      .include('createdBy', (u) => u.select('id', 'name', 'email'))
      .include('comments', (c) => c.select('id'))
      .orderBy((t) => {
        const field = t[sortBy];
        return sortOrder === 'asc' ? field.asc() : field.desc();
      })
      .limit(limit)
      .offset(offset)
      .all();

    const tasks = rows.map((t) => ({
      id: t.id,
      projectId: t.projectId,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      assigneeId: t.assigneeId,
      createdById: t.createdById,
      dueDate: t.dueDate,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      assignee: t.assignee,
      createdBy: t.createdBy,
      commentCount: t.comments.length,
    }));

    return jsonOk({
      tasks,
      pagination: {
        page,
        limit,
        total: total.count,
        totalPages: Math.ceil(total.count / limit),
      },
    });
  } catch (err) {
    console.error('List project tasks error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to fetch tasks', 500);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const { projectId } = await context.params;
  if (!uuidParamSchema.safeParse(projectId).success) {
    return jsonError('INVALID_ID', 'Invalid project ID', 400);
  }

  let access: Awaited<ReturnType<typeof getProjectWithAccess>>;
  try {
    access = await getProjectWithAccess(projectId, currentUser.id);
  } catch (err) {
    console.error('Project access check error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to verify project access', 500);
  }

  if (access.status === 'NOT_FOUND') {
    return jsonError('NOT_FOUND', 'Project not found', 404);
  }
  if (access.status === 'FORBIDDEN') {
    return jsonError('FORBIDDEN', access.reason, 403);
  }
  if (!access.canManage) {
    return jsonError(
      'FORBIDDEN',
      'Only workspace admins or project managers can create tasks',
      403,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('INVALID_JSON', 'Invalid JSON request body', 400);
  }

  const parsed = createTaskSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { title, description, status, priority, assigneeId, dueDate } = parsed.data;

  try {
    let assigneeUser: { id: string; name: string; email: string } | null = null;
    if (assigneeId) {
      const member = await db.orm.public.ProjectMember.select('id', 'userId')
        .where({ projectId, userId: assigneeId })
        .include('user', (u) => u.select('id', 'name', 'email'))
        .first();

      if (!member || !member.user) {
        return jsonError(
          'INVALID_ASSIGNEE',
          'Assignee must be a member of this project',
          400,
        );
      }
      assigneeUser = member.user;
    }

    const created = await db.transaction(async (tx) => {
      const task = await tx.orm.public.Task.select(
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
      ).create({
        projectId,
        title,
        description: description ?? null,
        status,
        priority,
        assigneeId: assigneeId ?? null,
        createdById: currentUser.id,
        dueDate: dueDate ?? null,
      });

      await tx.orm.public.ActivityLog.create({
        workspaceId: access.project.workspaceId,
        userId: currentUser.id,
        action: 'TASK_CREATED',
        entityType: 'TASK',
        entityId: task.id,
        description: `Created task "${task.title}" in project "${access.project.name}"`,
      });

      return task;
    });

    return jsonCreated({
      task: {
        ...created,
        assignee: assigneeUser,
        createdBy: {
          id: currentUser.id,
          name: currentUser.name,
          email: currentUser.email,
        },
        commentCount: 0,
      },
    });
  } catch (err) {
    console.error('Create task error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to create task', 500);
  }
}
