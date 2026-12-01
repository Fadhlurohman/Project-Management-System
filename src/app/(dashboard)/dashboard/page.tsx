import Link from 'next/link';
import { Suspense } from 'react';
import { db } from '@/lib/prisma';
import { requireCurrentUser } from '@/lib/auth/dal';
import { getWorkspaceDashboardSummary } from '@/lib/dashboard/workspace-summary';
import { DashboardOverviewClient } from '@/features/dashboard/DashboardOverviewClient';

async function DashboardContent() {
  const user = await requireCurrentUser();

  const memberships = await db.orm.public.WorkspaceMember.select('workspaceId', 'role')
    .where({ userId: user.id })
    .include('workspace', (w) => w.select('id', 'name'))
    .orderBy((m) => m.joinedAt.asc())
    .all();

  const workspaces = memberships
    .filter((m) => m.workspace !== null)
    .map((m) => ({
      id: m.workspace!.id,
      name: m.workspace!.name,
      role: m.role,
    }));

  if (workspaces.length === 0) {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            Selamat datang kembali, {user.name}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Masuk sebagai <span className="font-medium text-zinc-900">{user.email}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center">
          <h2 className="text-lg font-semibold text-zinc-900">Belum Ada Workspace</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Buat atau bergabung ke workspace untuk mulai mengelola project, tugas, dan anggota tim.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <Link
              href="/workspaces"
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800"
            >
              Buka Workspaces
            </Link>
            <Link
              href="/settings"
              className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              Pengaturan Profil
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const activeWorkspace = workspaces[0];
  const summary = await getWorkspaceDashboardSummary(
    activeWorkspace.id,
    user.id,
    activeWorkspace.role,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
          Welcome back, {user.name}
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Overview of your projects, task progress, upcoming deadlines, and recent activity.
        </p>
      </div>

      <DashboardOverviewClient
        workspaces={workspaces}
        initialSummary={{
          workspaceId: activeWorkspace.id,
          role: activeWorkspace.role,
          stats: summary.stats,
          tasksByStatus: summary.tasksByStatus,
          deadlineTasks: summary.deadlineTasks.map((t) => ({
            ...t,
            dueDate: t.dueDate.toISOString(),
          })),
          recentActivities: summary.recentActivities.map((a) => ({
            id: a.id,
            action: a.action,
            description: a.description,
            createdAt: a.createdAt.toISOString(),
            user: a.user ? { id: a.user.id, name: a.user.name } : null,
          })),
        }}
      />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-500">Loading dashboard...</div>}>
      <DashboardContent />
    </Suspense>
  );
}
