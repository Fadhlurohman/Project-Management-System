import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import {
  createWorkspaceSchema,
  listWorkspacesQuerySchema,
} from '@/lib/validations/workspace';
import { handleZodError, jsonCreated, jsonError, jsonOk } from '@/lib/api-response';

export async function GET(request: NextRequest) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  const rawQuery = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsedQuery = listWorkspacesQuerySchema.safeParse(rawQuery);
  if (!parsedQuery.success) {
    return handleZodError(parsedQuery.error);
  }

  const { page, limit, search } = parsedQuery.data;
  const offset = (page - 1) * limit;

  try {
    let baseQuery = db.orm.public.Workspace.where((w) =>
      w.members.some((m) => m.userId.eq(currentUser.id)),
    );

    if (search) {
      baseQuery = baseQuery.where((w) => w.name.ilike(`%${search}%`));
    }

    const total = await baseQuery.aggregate((agg) => ({
      count: agg.count(),
    }));

    const rows = await baseQuery
      .select('id', 'name', 'description', 'createdAt', 'updatedAt')
      .include('members', (m) => m.select('userId', 'role'))
      .orderBy((w) => w.createdAt.desc())
      .limit(limit)
      .offset(offset)
      .all();

    const workspaces = rows.map((ws) => {
      const myMembership = ws.members.find((m) => m.userId === currentUser.id);
      return {
        id: ws.id,
        name: ws.name,
        description: ws.description,
        createdAt: ws.createdAt,
        updatedAt: ws.updatedAt,
        role: myMembership?.role ?? 'MEMBER',
        memberCount: ws.members.length,
      };
    });

    return jsonOk({
      workspaces,
      pagination: {
        page,
        limit,
        total: total.count,
        totalPages: Math.ceil(total.count / limit),
      },
    });
  } catch (err) {
    console.error('List workspaces error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to fetch workspaces', 500);
  }
}

export async function POST(request: NextRequest) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('INVALID_JSON', 'Invalid JSON request body', 400);
  }

  const parsed = createWorkspaceSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { name, description } = parsed.data;

  try {
    const workspace = await db.transaction(async (tx) => {
      const created = await tx.orm.public.Workspace.select(
        'id',
        'name',
        'description',
        'createdAt',
        'updatedAt',
      ).create({
        name,
        description: description ?? null,
      });

      await tx.orm.public.WorkspaceMember.create({
        workspaceId: created.id,
        userId: currentUser.id,
        role: 'ADMIN',
      });

      await tx.orm.public.ActivityLog.create({
        workspaceId: created.id,
        userId: currentUser.id,
        action: 'WORKSPACE_CREATED',
        entityType: 'WORKSPACE',
        entityId: created.id,
        description: `Created workspace "${created.name}"`,
      });

      return created;
    });

    return jsonCreated({
      workspace: {
        ...workspace,
        role: 'ADMIN' as const,
        memberCount: 1,
      },
    });
  } catch (err) {
    console.error('Create workspace error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to create workspace', 500);
  }
}
