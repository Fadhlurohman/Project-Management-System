import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { db } from '@/lib/prisma';
import { requireCurrentUser } from '@/lib/auth/dal';
import { getWorkspaceMembership, hasWorkspaceRole } from '@/lib/auth/workspace-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { ProjectListClient } from '@/features/projects/ProjectListClient';

async function WorkspaceProjectsContent({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  if (!uuidParamSchema.safeParse(workspaceId).success) {
    notFound();
  }

  const user = await requireCurrentUser();
  const membership = await getWorkspaceMembership(workspaceId, user.id);
  if (!membership) {
    notFound();
  }

  const workspace = await db.orm.public.Workspace.select('id', 'name')
    .where({ id: workspaceId })
    .first();

  if (!workspace) {
    notFound();
  }

  const canManage = hasWorkspaceRole(membership.role, ['ADMIN', 'PROJECT_MANAGER']);

  let baseQuery = db.orm.public.Project.where({ workspaceId });
  if (membership.role === 'MEMBER') {
    baseQuery = baseQuery.where((p) => p.members.some((m) => m.userId.eq(user.id)));
  }

  const rows = await baseQuery
    .select('id', 'workspaceId', 'name', 'description', 'status', 'startDate', 'dueDate')
    .include('createdBy', (u) => u.select('id', 'name', 'email'))
    .include('members', (m) => m.select('id'))
    .include('tasks', (t) => t.select('id'))
    .orderBy((p) => p.createdAt.desc())
    .all();

  const initialProjects = rows.map((p) => ({
    id: p.id,
    workspaceId: p.workspaceId,
    name: p.name,
    description: p.description,
    status: p.status,
    startDate: p.startDate ? p.startDate.toISOString() : null,
    dueDate: p.dueDate ? p.dueDate.toISOString() : null,
    createdBy: p.createdBy ?? null,
    memberCount: p.members.length,
    taskCount: p.tasks.length,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <Link href="/workspaces" className="hover:text-zinc-900">
              Workspaces
            </Link>
            <span>/</span>
            <Link href={`/workspaces/${workspace.id}`} className="hover:text-zinc-900">
              {workspace.name}
            </Link>
            <span>/</span>
            <span className="font-medium text-zinc-900">Projects</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900">
            {workspace.name} — Projects
          </h1>
        </div>

        <Link
          href={`/workspaces/${workspace.id}`}
          className="self-start rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 sm:self-auto"
        >
          Back to Workspace
        </Link>
      </div>

      <ProjectListClient
        workspaceId={workspace.id}
        canManage={canManage}
        initialProjects={initialProjects}
      />
    </div>
  );
}

export default function WorkspaceProjectsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-500">Loading projects...</div>}>
      <WorkspaceProjectsContent params={params} />
    </Suspense>
  );
}
