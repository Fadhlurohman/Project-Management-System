import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { listTasksQuerySchema } from '@/lib/validations/task';
import { handleZodError, jsonError, jsonOk } from '@/lib/api-response';

export async function GET(request: NextRequest) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const rawQuery = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsedQuery = listTasksQuerySchema.safeParse(rawQuery);
  if (!parsedQuery.success) {
    return handleZodError(parsedQuery.error);
  }

  const { page, limit, search, status, priority, sortBy, sortOrder } = parsedQuery.data;
  const offset = (page - 1) * limit;

  try {
    let baseQuery = db.orm.public.Task.where({ assigneeId: currentUser.id });

    if (status) {
      baseQuery = baseQuery.where({ status });
    }
    if (priority) {
      baseQuery = baseQuery.where({ priority });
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
      .include('project', (p) =>
        p
          .select('id', 'name', 'workspaceId')
          .include('workspace', (w) => w.select('id', 'name')),
      )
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
      project: t.project,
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
    console.error('List my tasks error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to fetch tasks', 500);
  }
}
