import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { db } from '@/lib/prisma';
import { requireCurrentUser } from '@/lib/auth/dal';
import { getWorkspaceMembership } from '@/lib/auth/workspace-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import {
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_STYLES,
} from '@/features/projects/ProjectListClient';

async function WorkspaceDetailContent({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  if (!uuidParamSchema.safeParse(workspaceId).success) {
    notFound();
  }

  const user = await requireCurrentUser();
  const membership = await getWorkspaceMembership(workspaceId, user.id);
  if (!membership) {
    notFound();
  }

  const workspace = await db.orm.public.Workspace.select('id', 'name', 'description', 'createdAt')
    .where({ id: workspaceId })
    .first();

  if (!workspace) {
    notFound();
  }

  let projectsQuery = db.orm.public.Project.where({ workspaceId });
  if (membership.role === 'MEMBER') {
    projectsQuery = projectsQuery.where((p) => p.members.some((m) => m.userId.eq(user.id)));
  }

  const recentProjects = await projectsQuery
    .select('id', 'name', 'description', 'status', 'dueDate')
    .include('members', (m) => m.select('id'))
    .orderBy((p) => p.createdAt.desc())
    .limit(6)
    .all();

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">{workspace.name}</h1>
            <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
              {membership.role}
            </span>
          </div>
          {workspace.description && (
            <p className="mt-1 text-sm text-zinc-600">{workspace.description}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/workspaces/${workspace.id}/projects`}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800"
          >
            Projects
          </Link>
          <Link
            href={`/workspaces/${workspace.id}/members`}
            className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
          >
            Team Members
          </Link>
          <Link
            href={`/workspaces/${workspace.id}/activities`}
            className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
          >
            Activity Log
          </Link>
          {membership.role === 'ADMIN' && (
            <Link
              href={`/workspaces/${workspace.id}/settings`}
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              Workspace Settings
            </Link>
          )}
        </div>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">Projects</h2>
            <p className="text-sm text-zinc-600">
              {membership.role === 'MEMBER'
                ? 'Projects you are assigned to in this workspace.'
                : 'Recent projects in this workspace.'}
            </p>
          </div>
          <Link
            href={`/workspaces/${workspace.id}/projects`}
            className="text-sm font-medium text-zinc-900 hover:underline"
          >
            View all &rarr;
          </Link>
        </div>

        {recentProjects.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-600">
            No projects to display yet.{' '}
            <Link
              href={`/workspaces/${workspace.id}/projects`}
              className="font-medium text-zinc-900 underline"
            >
              Go to Projects
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recentProjects.map((project) => (
              <Link
                key={project.id}
                href={`/projects/${project.id}`}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 p-4 transition hover:border-zinc-400"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-zinc-900">{project.name}</h3>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${PROJECT_STATUS_STYLES[project.status]}`}
                    >
                      {PROJECT_STATUS_LABELS[project.status]}
                    </span>
                  </div>
                  {project.description && (
                    <p className="mt-1.5 line-clamp-2 text-xs text-zinc-600">
                      {project.description}
                    </p>
                  )}
                </div>
                <p className="mt-3 text-xs text-zinc-500">
                  {project.members.length} {project.members.length === 1 ? 'member' : 'members'}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function WorkspaceDetailPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-500">Loading workspace...</div>}>
      <WorkspaceDetailContent params={params} />
    </Suspense>
  );
}
