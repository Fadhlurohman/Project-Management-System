'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { WorkspaceRole } from '@/lib/validations/workspace';
import { TASK_STATUSES, type TaskPriority, type TaskStatus } from '@/lib/validations/task';
import {
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_STYLES,
  TASK_STATUS_LABELS,
  TASK_STATUS_STYLES,
  formatTaskDate,
} from '@/features/tasks/task-ui';

export type DashboardWorkspaceOption = {
  id: string;
  name: string;
  role: WorkspaceRole;
};

export type DashboardSummaryPayload = {
  workspaceId: string;
  role: WorkspaceRole;
  stats: {
    totalProjects: number;
    inProgressProjects: number;
    completedProjects: number;
    myTasksCount: number;
    totalScopedTasks: number;
  };
  tasksByStatus: Record<TaskStatus, number>;
  deadlineTasks: Array<{
    id: string;
    title: string;
    status: TaskStatus;
    priority: TaskPriority;
    dueDate: string;
    isOverdue: boolean;
    project: {
      id: string;
      name: string;
    };
    assignee: {
      id: string;
      name: string;
    } | null;
  }>;
  recentActivities: Array<{
    id: string;
    action: string;
    description: string;
    createdAt: string;
    user: {
      id: string;
      name: string;
    } | null;
  }>;
};

export function DashboardOverviewClient({
  workspaces,
  initialSummary,
}: {
  workspaces: DashboardWorkspaceOption[];
  initialSummary: DashboardSummaryPayload;
}) {
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState(initialSummary.workspaceId);
  const [summary, setSummary] = useState<DashboardSummaryPayload>(initialSummary);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleWorkspaceChange(nextWorkspaceId: string) {
    setSelectedWorkspaceId(nextWorkspaceId);
    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch(`/api/workspaces/${nextWorkspaceId}/dashboard`);
      const payload = (await response.json()) as {
        data?: DashboardSummaryPayload;
        error?: { message?: string };
      };

      if (!response.ok || !payload.data) {
        setError(payload.error?.message || 'Gagal memuat dashboard workspace');
        return;
      }

      setSummary(payload.data);
    } catch {
      setError('Terjadi kesalahan jaringan saat mengganti workspace.');
    } finally {
      setIsLoading(false);
    }
  }

  const totalTasks = summary.stats.totalScopedTasks;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="dash-workspace" className="text-sm font-medium text-zinc-700">
            Workspace:
          </label>
          <select
            id="dash-workspace"
            value={selectedWorkspaceId}
            disabled={isLoading}
            onChange={(e) => void handleWorkspaceChange(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none"
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name} ({ws.role})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/workspaces/${selectedWorkspaceId}/projects`}
            className="rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800"
          >
            Lihat Project
          </Link>
          <Link
            href={`/workspaces/${selectedWorkspaceId}/activities`}
            className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
          >
            Activity Log
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-zinc-500">Total Project</p>
          <p className="mt-2 text-3xl font-bold text-zinc-900">
            {summary.stats.totalProjects}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-zinc-500">Project Berjalan</p>
          <p className="mt-2 text-3xl font-bold text-blue-700">
            {summary.stats.inProgressProjects}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-zinc-500">Project Selesai</p>
          <p className="mt-2 text-3xl font-bold text-emerald-700">
            {summary.stats.completedProjects}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-zinc-500">Tugas Saya</p>
          <p className="mt-2 text-3xl font-bold text-zinc-900">
            {summary.stats.myTasksCount}
          </p>
        </div>
      </div>

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">Tugas Berdasarkan Status</h2>
            <p className="text-xs text-zinc-500">
              {summary.role === 'MEMBER'
                ? 'Ringkasan tugas yang ditugaskan kepada Anda di workspace ini.'
                : 'Ringkasan seluruh tugas di semua project pada workspace ini.'}
            </p>
          </div>
          <span className="text-xs font-medium text-zinc-500">
            {totalTasks} tugas
          </span>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TASK_STATUSES.map((status) => {
            const count = summary.tasksByStatus[status];
            const percent = totalTasks > 0 ? Math.round((count / totalTasks) * 100) : 0;

            return (
              <div key={status} className="rounded-xl border border-zinc-200 p-4">
                <div className="flex items-center justify-between">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${TASK_STATUS_STYLES[status]}`}
                  >
                    {TASK_STATUS_LABELS[status]}
                  </span>
                  <span className="text-lg font-bold text-zinc-900">{count}</span>
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                  <div
                    className="h-full rounded-full bg-zinc-900 transition-all"
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-zinc-500">{percent}% dari total</p>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                Deadline Terdekat &amp; Terlambat
              </h2>
              <p className="text-xs text-zinc-500">
                Incomplete tasks due within the next 7 days or overdue.
              </p>
            </div>
            <Link href="/tasks" className="text-xs font-medium text-zinc-900 hover:underline">
              My Tasks &rarr;
            </Link>
          </div>

          <div className="mt-4 divide-y divide-zinc-200">
            {summary.deadlineTasks.length === 0 ? (
              <p className="py-6 text-center text-sm text-zinc-500">
                No upcoming or overdue tasks.
              </p>
            ) : (
              summary.deadlineTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/tasks/${task.id}`}
                        className="text-sm font-medium text-zinc-900 hover:underline"
                      >
                        {task.title}
                      </Link>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${TASK_PRIORITY_STYLES[task.priority]}`}
                      >
                        {TASK_PRIORITY_LABELS[task.priority]}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500">
                      <Link href={`/projects/${task.project.id}`} className="hover:underline">
                        {task.project.name}
                      </Link>
                      {task.assignee ? ` • ${task.assignee.name}` : ' • Unassigned'}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 text-xs font-medium ${
                      task.isOverdue ? 'text-red-600' : 'text-zinc-600'
                    }`}
                  >
                    {formatTaskDate(task.dueDate)}
                    {task.isOverdue ? ' (Overdue)' : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">Recent Activity</h2>
              <p className="text-xs text-zinc-500">Latest updates across this workspace.</p>
            </div>
            <Link
              href={`/workspaces/${selectedWorkspaceId}/activities`}
              className="text-xs font-medium text-zinc-900 hover:underline"
            >
              View all &rarr;
            </Link>
          </div>

          <div className="mt-4 divide-y divide-zinc-200">
            {summary.recentActivities.length === 0 ? (
              <p className="py-6 text-center text-sm text-zinc-500">No recent activity.</p>
            ) : (
              summary.recentActivities.map((activity) => (
                <div key={activity.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-900">
                      {activity.user?.name ?? 'System'}
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      {new Date(activity.createdAt).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-600">{activity.description}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
