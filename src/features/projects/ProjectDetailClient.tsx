'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { PROJECT_STATUSES, type ProjectStatus } from '@/lib/validations/project';
import {
  PROJECT_STATUS_LABELS,
  PROJECT_STATUS_STYLES,
} from '@/features/projects/ProjectListClient';

export type ProjectMemberItem = {
  id: string;
  projectId: string;
  userId: string;
  joinedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
};

export type WorkspaceMemberOption = {
  userId: string;
  name: string;
  email: string;
  role: string;
};

export type ProjectDetailData = {
  id: string;
  workspaceId: string;
  workspaceName: string;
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
  taskCount: number;
};

function toDateInputValue(iso: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

function formatDateDisplay(iso: string | null): string {
  if (!iso) return 'Not set';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Not set';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function ProjectDetailClient({
  initialProject,
  initialMembers,
  workspaceMembers,
  canManage,
}: {
  initialProject: ProjectDetailData;
  initialMembers: ProjectMemberItem[];
  workspaceMembers: WorkspaceMemberOption[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [project, setProject] = useState<ProjectDetailData>(initialProject);
  const [members, setMembers] = useState<ProjectMemberItem[]>(initialMembers);

  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(initialProject.name);
  const [description, setDescription] = useState(initialProject.description ?? '');
  const [status, setStatus] = useState<ProjectStatus>(initialProject.status);
  const [startDate, setStartDate] = useState(toDateInputValue(initialProject.startDate));
  const [dueDate, setDueDate] = useState(toDateInputValue(initialProject.dueDate));
  const [isSaving, setIsSaving] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [selectedUserId, setSelectedUserId] = useState('');
  const [isAddingMember, setIsAddingMember] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const availableWorkspaceMembers = useMemo(() => {
    const memberUserIds = new Set(members.map((m) => m.userId));
    return workspaceMembers.filter((wm) => !memberUserIds.has(wm.userId));
  }, [members, workspaceMembers]);

  async function handleUpdateProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setIsSaving(true);

    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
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
        data?: {
          project: {
            name: string;
            description: string | null;
            status: ProjectStatus;
            startDate: string | null;
            dueDate: string | null;
          };
        };
        error?: { message?: string; details?: Record<string, string[]> };
      };

      if (!response.ok || !payload.data) {
        const detailMsg = payload.error?.details
          ? Object.values(payload.error.details).flat()[0]
          : undefined;
        setError(detailMsg || payload.error?.message || 'Failed to update project');
        return;
      }

      setProject((prev) => ({
        ...prev,
        ...payload.data!.project,
      }));
      setIsEditing(false);
      setSuccess('Project updated successfully.');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteProject() {
    setError(null);
    setIsDeleting(true);
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: { message?: string } };
        setError(payload.error?.message || 'Failed to delete project');
        setIsDeleting(false);
        return;
      }

      router.push(`/workspaces/${project.workspaceId}/projects`);
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
      setIsDeleting(false);
    }
  }

  async function handleAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedUserId) return;

    setError(null);
    setSuccess(null);
    setIsAddingMember(true);

    try {
      const response = await fetch(`/api/projects/${project.id}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: selectedUserId }),
      });

      const payload = (await response.json()) as {
        data?: { member: ProjectMemberItem };
        error?: { message?: string };
      };

      if (!response.ok || !payload.data) {
        setError(payload.error?.message || 'Failed to add project member');
        return;
      }

      setMembers((prev) => [...prev, payload.data!.member]);
      setSelectedUserId('');
      setSuccess('Member added to project.');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setIsAddingMember(false);
    }
  }

  async function handleRemoveMember(memberId: string) {
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch(`/api/projects/${project.id}/members/${memberId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: { message?: string } };
        setError(payload.error?.message || 'Failed to remove project member');
        return;
      }

      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      setSuccess('Member removed from project.');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-zinc-500">
        <Link href={`/workspaces/${project.workspaceId}`} className="hover:text-zinc-900">
          {project.workspaceName}
        </Link>
        <span>/</span>
        <Link
          href={`/workspaces/${project.workspaceId}/projects`}
          className="hover:text-zinc-900"
        >
          Projects
        </Link>
        <span>/</span>
        <span className="font-medium text-zinc-900">{project.name}</span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-zinc-900">{project.name}</h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${PROJECT_STATUS_STYLES[project.status]}`}
              >
                {PROJECT_STATUS_LABELS[project.status]}
              </span>
            </div>
            {project.description && (
              <p className="mt-2 max-w-2xl text-sm text-zinc-600">{project.description}</p>
            )}

            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-zinc-500">
              <span>Start Date: {formatDateDisplay(project.startDate)}</span>
              <span>Due Date: {formatDateDisplay(project.dueDate)}</span>
              <span>Tasks: {project.taskCount}</span>
              {project.createdBy && <span>Created by: {project.createdBy.name}</span>}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Link
              href={`/projects/${project.id}/board`}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800"
            >
              Kanban Board
            </Link>

            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing((prev) => !prev);
                    setConfirmDelete(false);
                  }}
                  className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
                >
                  {isEditing ? 'Cancel Edit' : 'Edit Project'}
                </button>

                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50"
                  >
                    Delete
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={handleDeleteProject}
                      className="rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
                    >
                      {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-50"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {isEditing && canManage && (
          <form
            onSubmit={handleUpdateProject}
            className="mt-6 space-y-4 border-t border-zinc-200 pt-6"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-name" className="block text-sm font-medium text-zinc-700">
                  Project Name
                </label>
                <input
                  id="edit-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                />
              </div>

              <div>
                <label htmlFor="edit-status" className="block text-sm font-medium text-zinc-700">
                  Status
                </label>
                <select
                  id="edit-status"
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
            </div>

            <div>
              <label htmlFor="edit-desc" className="block text-sm font-medium text-zinc-700">
                Description
              </label>
              <textarea
                id="edit-desc"
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-start" className="block text-sm font-medium text-zinc-700">
                  Start Date
                </label>
                <input
                  id="edit-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                />
              </div>

              <div>
                <label htmlFor="edit-due" className="block text-sm font-medium text-zinc-700">
                  Due Date
                </label>
                <input
                  id="edit-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSaving}
                className="rounded-lg bg-zinc-900 px-5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
              >
                {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">
              Project Members ({members.length})
            </h2>
            <p className="text-sm text-zinc-600">
              Only workspace members assigned to this project can be assigned tasks here.
            </p>
          </div>
        </div>

        {canManage && (
          <form onSubmit={handleAddMember} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              disabled={availableWorkspaceMembers.length === 0}
              className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900 disabled:bg-zinc-100"
            >
              <option value="">
                {availableWorkspaceMembers.length === 0
                  ? 'All workspace members are already in this project'
                  : 'Select a workspace member to add...'}
              </option>
              {availableWorkspaceMembers.map((wm) => (
                <option key={wm.userId} value={wm.userId}>
                  {wm.name} ({wm.email}) — {wm.role}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={isAddingMember || !selectedUserId}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
            >
              {isAddingMember ? 'Adding...' : 'Add Member'}
            </button>
          </form>
        )}

        <div className="mt-6 divide-y divide-zinc-200">
          {members.length === 0 ? (
            <p className="py-4 text-sm text-zinc-500">No members assigned to this project yet.</p>
          ) : (
            members.map((member) => (
              <div
                key={member.id}
                className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-medium text-zinc-900">{member.user.name}</p>
                  <p className="text-xs text-zinc-500">{member.user.email}</p>
                </div>

                {canManage && (
                  <button
                    type="button"
                    onClick={() => handleRemoveMember(member.id)}
                    className="self-start rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 sm:self-auto"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

    </div>
  );
}
