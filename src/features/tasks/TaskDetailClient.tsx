'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskPriority,
  type TaskStatus,
} from '@/lib/validations/task';
import {
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_STYLES,
  TASK_STATUS_LABELS,
  TASK_STATUS_STYLES,
  formatTaskDate,
} from '@/features/tasks/task-ui';
import type { ProjectAssigneeOption } from '@/features/tasks/ProjectTasksClient';

export type TaskCommentItem = {
  id: string;
  taskId: string;
  userId: string;
  content: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
  } | null;
};

export type TaskDetailData = {
  id: string;
  projectId: string;
  projectName: string;
  workspaceId: string;
  workspaceName: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  dueDate: string | null;
  assignee: {
    id: string;
    name: string;
    email: string;
  } | null;
  createdBy: {
    id: string;
    name: string;
    email: string;
  } | null;
};

function toDateInputValue(iso: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

export function TaskDetailClient({
  initialTask,
  initialComments,
  projectMembers,
  currentUserId,
  canManageTask,
  canUpdateStatus,
}: {
  initialTask: TaskDetailData;
  initialComments: TaskCommentItem[];
  projectMembers: ProjectAssigneeOption[];
  currentUserId: string;
  canManageTask: boolean;
  canUpdateStatus: boolean;
}) {
  const router = useRouter();
  const [task, setTask] = useState<TaskDetailData>(initialTask);
  const [comments, setComments] = useState<TaskCommentItem[]>(initialComments);

  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(initialTask.title);
  const [description, setDescription] = useState(initialTask.description ?? '');
  const [status, setStatus] = useState<TaskStatus>(initialTask.status);
  const [priority, setPriority] = useState<TaskPriority>(initialTask.priority);
  const [assigneeId, setAssigneeId] = useState(initialTask.assigneeId ?? '');
  const [dueDate, setDueDate] = useState(toDateInputValue(initialTask.dueDate));
  const [isSaving, setIsSaving] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [commentContent, setCommentContent] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleStatusUpdate(newStatus: TaskStatus) {
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });

      const payload = (await response.json()) as {
        error?: { message?: string };
      };

      if (!response.ok) {
        setError(payload.error?.message || 'Failed to update status');
        return;
      }

      setTask((prev) => ({ ...prev, status: newStatus }));
      setStatus(newStatus);
      setSuccess('Task status updated.');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    }
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setIsSaving(true);

    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description: description.trim() ? description.trim() : null,
          status,
          priority,
          assigneeId: assigneeId || null,
          dueDate: dueDate || null,
        }),
      });

      const payload = (await response.json()) as {
        data?: {
          task: {
            title: string;
            description: string | null;
            status: TaskStatus;
            priority: TaskPriority;
            assigneeId: string | null;
            dueDate: string | null;
            assignee: { id: string; name: string; email: string } | null;
          };
        };
        error?: { message?: string; details?: Record<string, string[]> };
      };

      if (!response.ok || !payload.data) {
        const detailMsg = payload.error?.details
          ? Object.values(payload.error.details).flat()[0]
          : undefined;
        setError(detailMsg || payload.error?.message || 'Failed to update task');
        return;
      }

      setTask((prev) => ({
        ...prev,
        ...payload.data!.task,
      }));
      setIsEditing(false);
      setSuccess('Task updated successfully.');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteTask() {
    setError(null);
    setIsDeleting(true);
    try {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: { message?: string } };
        setError(payload.error?.message || 'Failed to delete task');
        setIsDeleting(false);
        return;
      }

      router.push(`/projects/${task.projectId}`);
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
      setIsDeleting(false);
    }
  }

  async function handleAddComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!commentContent.trim()) return;

    setError(null);
    setIsPostingComment(true);

    try {
      const response = await fetch(`/api/tasks/${task.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: commentContent }),
      });

      const payload = (await response.json()) as {
        data?: { comment: TaskCommentItem };
        error?: { message?: string };
      };

      if (!response.ok || !payload.data) {
        setError(payload.error?.message || 'Failed to post comment');
        return;
      }

      setComments((prev) => [...prev, payload.data!.comment]);
      setCommentContent('');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setIsPostingComment(false);
    }
  }

  async function handleDeleteComment(commentId: string) {
    setError(null);
    try {
      const response = await fetch(`/api/comments/${commentId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: { message?: string } };
        setError(payload.error?.message || 'Failed to delete comment');
        return;
      }

      setComments((prev) => prev.filter((c) => c.id !== commentId));
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">
        <Link href={`/workspaces/${task.workspaceId}`} className="hover:text-zinc-900">
          {task.workspaceName}
        </Link>
        <span>/</span>
        <Link href={`/projects/${task.projectId}`} className="hover:text-zinc-900">
          {task.projectName}
        </Link>
        <span>/</span>
        <span className="font-medium text-zinc-900">{task.title}</span>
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
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-zinc-900">{task.title}</h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TASK_STATUS_STYLES[task.status]}`}
              >
                {TASK_STATUS_LABELS[task.status]}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TASK_PRIORITY_STYLES[task.priority]}`}
              >
                {TASK_PRIORITY_LABELS[task.priority]}
              </span>
            </div>

            {task.description ? (
              <p className="max-w-3xl whitespace-pre-wrap text-sm text-zinc-700">
                {task.description}
              </p>
            ) : (
              <p className="text-sm italic text-zinc-400">No description provided.</p>
            )}

            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-xs text-zinc-500">
              <span>Assignee: {task.assignee ? task.assignee.name : 'Unassigned'}</span>
              <span>Due Date: {formatTaskDate(task.dueDate)}</span>
              {task.createdBy && <span>Created by: {task.createdBy.name}</span>}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {canUpdateStatus && (
              <select
                aria-label="Task status"
                value={task.status}
                onChange={(e) => handleStatusUpdate(e.target.value as TaskStatus)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 focus:border-zinc-900 focus:outline-none"
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {TASK_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            )}

            {canManageTask && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing((prev) => !prev);
                    setConfirmDelete(false);
                  }}
                  className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
                >
                  {isEditing ? 'Cancel Edit' : 'Edit Task'}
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
                      onClick={handleDeleteTask}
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

        {isEditing && canManageTask && (
          <form
            onSubmit={handleSaveEdit}
            className="mt-6 space-y-4 border-t border-zinc-200 pt-6"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="task-title" className="block text-sm font-medium text-zinc-700">
                  Title
                </label>
                <input
                  id="task-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={200}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                />
              </div>

              <div>
                <label htmlFor="task-assignee" className="block text-sm font-medium text-zinc-700">
                  Assignee
                </label>
                <select
                  id="task-assignee"
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                >
                  <option value="">Unassigned</option>
                  {projectMembers.map((pm) => (
                    <option key={pm.userId} value={pm.userId}>
                      {pm.name} ({pm.email})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="task-desc" className="block text-sm font-medium text-zinc-700">
                Description
              </label>
              <textarea
                id="task-desc"
                rows={3}
                maxLength={5000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="task-status" className="block text-sm font-medium text-zinc-700">
                  Status
                </label>
                <select
                  id="task-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className="mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                >
                  {TASK_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {TASK_STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="task-priority" className="block text-sm font-medium text-zinc-700">
                  Priority
                </label>
                <select
                  id="task-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                >
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {TASK_PRIORITY_LABELS[p]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="task-due" className="block text-sm font-medium text-zinc-700">
                  Due Date
                </label>
                <input
                  id="task-due"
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
        <h2 className="text-lg font-semibold text-zinc-900">Comments ({comments.length})</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Discuss progress, blockers, or handoff notes with your team.
        </p>

        <form onSubmit={handleAddComment} className="mt-4 space-y-3">
          <textarea
            rows={3}
            required
            maxLength={2000}
            value={commentContent}
            onChange={(e) => setCommentContent(e.target.value)}
            placeholder="Write a comment..."
            className="block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isPostingComment || !commentContent.trim()}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
            >
              {isPostingComment ? 'Posting...' : 'Post Comment'}
            </button>
          </div>
        </form>

        <div className="mt-6 divide-y divide-zinc-200">
          {comments.length === 0 ? (
            <p className="py-4 text-sm text-zinc-500">No comments yet.</p>
          ) : (
            comments.map((comment) => {
              const canDeleteComment = comment.userId === currentUserId || canManageTask;
              return (
                <div key={comment.id} className="py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-sm font-medium text-zinc-900">
                        {comment.user?.name ?? 'Unknown User'}
                      </span>
                      <span className="ml-2 text-xs text-zinc-400">
                        {new Date(comment.createdAt).toLocaleString('en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    {canDeleteComment && (
                      <button
                        type="button"
                        onClick={() => handleDeleteComment(comment.id)}
                        className="text-xs font-medium text-red-600 hover:underline"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm text-zinc-700">
                    {comment.content}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
