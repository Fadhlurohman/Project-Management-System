'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { PROJECT_STATUSES, type ProjectStatus } from '@/lib/validations/project';

export type ProjectSummaryItem = {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  startDate: string | null;
  dueDate: string | null;
  createdBy: {
    id: string;
    name: string;
    email: string;
  } | null;
  memberCount: number;
  taskCount: number;
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  PLANNING: 'Planning',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
  ON_HOLD: 'On Hold',
};

export const PROJECT_STATUS_STYLES: Record<ProjectStatus, string> = {
  PLANNING: 'bg-zinc-100 text-zinc-700',
  IN_PROGRESS: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-emerald-100 text-emerald-800',
  ON_HOLD: 'bg-amber-100 text-amber-800',
};

function formatDateDisplay(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function ProjectListClient({
  workspaceId,
  canManage,
  initialProjects,
}: {
  workspaceId: string;
  canManage: boolean;
  initialProjects: ProjectSummaryItem[];
}) {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummaryItem[]>(initialProjects);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ProjectStatus>('ALL');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('PLANNING');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((project) => {
      const matchesStatus = statusFilter === 'ALL' || project.status === statusFilter;
      const matchesSearch =
        !q ||
        project.name.toLowerCase().includes(q) ||
        (project.description?.toLowerCase().includes(q) ?? false);
      return matchesStatus && matchesSearch;
    });
  }, [projects, search, statusFilter]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsCreating(true);

    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description: description.trim() ? description.trim() : null,
          status,
          startDate: startDate ? startDate : null,
          dueDate: dueDate ? dueDate : null,
        }),
      });

      const payload = (await response.json()) as {
        data?: { project: ProjectSummaryItem };
        error?: { message?: string; details?: Record<string, string[]> };
      };

      if (!response.ok || !payload.data) {
        const detailMsg = payload.error?.details
          ? Object.values(payload.error.details).flat()[0]
          : undefined;
        setError(detailMsg || payload.error?.message || 'Failed to create project');
        return;
      }

      setProjects((prev) => [payload.data!.project, ...prev]);
      setName('');
      setDescription('');
      setStatus('PLANNING');
      setStartDate('');
      setDueDate('');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div className={canManage ? 'grid gap-8 lg:grid-cols-3' : 'space-y-6'}>
      {canManage && (
        <section className="h-fit rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm lg:col-span-1">
          <h2 className="text-lg font-semibold text-zinc-900">Create Project</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Start a new project inside this workspace and assign team members.
          </p>

          <form onSubmit={handleCreate} className="mt-4 space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="proj-name" className="block text-sm font-medium text-zinc-700">
                Project Name
              </label>
              <input
                id="proj-name"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Website Redesign"
                className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
              />
            </div>

            <div>
              <label htmlFor="proj-desc" className="block text-sm font-medium text-zinc-700">
                Description (optional)
              </label>
              <textarea
                id="proj-desc"
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Goals, deliverables, or scope..."
                className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
              />
            </div>

            <div>
              <label htmlFor="proj-status" className="block text-sm font-medium text-zinc-700">
                Status
              </label>
              <select
                id="proj-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {PROJECT_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="proj-start" className="block text-sm font-medium text-zinc-700">
                  Start Date
                </label>
                <input
                  id="proj-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                />
              </div>

              <div>
                <label htmlFor="proj-due" className="block text-sm font-medium text-zinc-700">
                  Due Date
                </label>
                <input
                  id="proj-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isCreating}
              className="w-full rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
            >
              {isCreating ? 'Creating...' : 'Create Project'}
            </button>
          </form>
        </section>
      )}

      <section className={canManage ? 'space-y-4 lg:col-span-2' : 'space-y-4'}>
        <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:flex-row">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects..."
            className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ProjectStatus)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
          >
            <option value="ALL">All Statuses</option>
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PROJECT_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>

        {filteredProjects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-600">
            {projects.length === 0
              ? canManage
                ? 'No projects in this workspace yet. Create your first project.'
                : 'You are not assigned to any projects in this workspace yet.'
              : 'No projects match your current filter.'}
          </div>
        ) : (
          filteredProjects.map((project) => (
            <div
              key={project.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    href={`/projects/${project.id}`}
                    className="text-lg font-semibold text-zinc-900 hover:underline"
                  >
                    {project.name}
                  </Link>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${PROJECT_STATUS_STYLES[project.status]}`}
                  >
                    {PROJECT_STATUS_LABELS[project.status]}
                  </span>
                </div>

                {project.description && (
                  <p className="line-clamp-2 text-sm text-zinc-600">{project.description}</p>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-zinc-500">
                  <span>
                    {project.memberCount} {project.memberCount === 1 ? 'member' : 'members'}
                  </span>
                  <span>
                    {project.taskCount} {project.taskCount === 1 ? 'task' : 'tasks'}
                  </span>
                  <span>Due: {formatDateDisplay(project.dueDate)}</span>
                  {project.createdBy && <span>Lead: {project.createdBy.name}</span>}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Link
                  href={`/projects/${project.id}`}
                  className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
                >
                  Open Project
                </Link>
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
