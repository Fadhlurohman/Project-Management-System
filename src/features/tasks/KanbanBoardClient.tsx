'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type DragEvent } from 'react';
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
  formatTaskDate,
} from '@/features/tasks/task-ui';
import type { ProjectTaskItem } from '@/features/tasks/ProjectTasksClient';

const COLUMN_ACCENT_STYLES: Record<TaskStatus, string> = {
  TODO: 'border-t-zinc-400',
  IN_PROGRESS: 'border-t-blue-500',
  REVIEW: 'border-t-purple-500',
  DONE: 'border-t-emerald-500',
};

function isTaskOverdue(dueDate: string | null, status: TaskStatus): boolean {
  if (!dueDate || status === 'DONE') return false;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return due.getTime() < today.getTime();
}

export function KanbanBoardClient({
  projectId,
  projectName,
  workspaceId,
  workspaceName,
  currentUserId,
  canManage,
  initialTasks,
}: {
  projectId: string;
  projectName: string;
  workspaceId: string;
  workspaceName: string;
  currentUserId: string;
  canManage: boolean;
  initialTasks: ProjectTaskItem[];
}) {
  const router = useRouter();
  const [tasks, setTasks] = useState<ProjectTaskItem[]>(initialTasks);
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TaskPriority>('ALL');
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<TaskStatus | null>(null);
  const [pendingTaskIds, setPendingTaskIds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((task) => {
      const matchesPriority = priorityFilter === 'ALL' || task.priority === priorityFilter;
      const matchesSearch =
        !q ||
        task.title.toLowerCase().includes(q) ||
        (task.assignee?.name.toLowerCase().includes(q) ?? false);
      return matchesPriority && matchesSearch;
    });
  }, [tasks, search, priorityFilter]);

  const tasksByStatus = useMemo(() => {
    const grouped: Record<TaskStatus, ProjectTaskItem[]> = {
      TODO: [],
      IN_PROGRESS: [],
      REVIEW: [],
      DONE: [],
    };
    for (const task of filteredTasks) {
      grouped[task.status].push(task);
    }
    return grouped;
  }, [filteredTasks]);

  async function moveTaskToStatus(taskId: string, targetStatus: TaskStatus) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === targetStatus) return;

    const canMove = canManage || task.assigneeId === currentUserId;
    if (!canMove) {
      setError('You can only move tasks that are assigned to you.');
      return;
    }

    const previousStatus = task.status;
    setError(null);
    setPendingTaskIds((prev) => ({ ...prev, [taskId]: true }));

    // Optimistic update
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: targetStatus } : t)),
    );

    try {
      const response = await fetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: targetStatus }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: { message?: string };
      };

      if (!response.ok) {
        // Rollback on API failure
        setTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, status: previousStatus } : t)),
        );
        setError(
          payload.error?.message ||
            `Failed to move "${task.title}" to ${TASK_STATUS_LABELS[targetStatus]}. Changes reverted.`,
        );
        return;
      }

      router.refresh();
    } catch {
      // Rollback on network failure
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: previousStatus } : t)),
      );
      setError(
        `Network error while moving "${task.title}". Card restored to ${TASK_STATUS_LABELS[previousStatus]}.`,
      );
    } finally {
      setPendingTaskIds((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
    }
  }

  function handleDragStart(event: DragEvent<HTMLDivElement>, task: ProjectTaskItem) {
    const canMove = canManage || task.assigneeId === currentUserId;
    if (!canMove) {
      event.preventDefault();
      return;
    }
    setDraggedTaskId(task.id);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', task.id);
  }

  function handleDragEnd() {
    setDraggedTaskId(null);
    setDragOverStatus(null);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>, status: TaskStatus) {
    if (!draggedTaskId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragOverStatus !== status) {
      setDragOverStatus(status);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, targetStatus: TaskStatus) {
    event.preventDefault();
    const taskId = draggedTaskId || event.dataTransfer.getData('text/plain');
    setDraggedTaskId(null);
    setDragOverStatus(null);
    if (taskId) {
      void moveTaskToStatus(taskId, targetStatus);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">
            <Link href={`/workspaces/${workspaceId}`} className="hover:text-zinc-900">
              {workspaceName}
            </Link>
            <span>/</span>
            <Link href={`/projects/${projectId}`} className="hover:text-zinc-900">
              {projectName}
            </Link>
            <span>/</span>
            <span className="font-medium text-zinc-900">Kanban Board</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900">
            {projectName} — Kanban Board
          </h1>
        </div>

        <Link
          href={`/projects/${projectId}`}
          className="self-start rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 sm:self-auto"
        >
          Back to Project
        </Link>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:flex-row">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter cards by title or assignee..."
          className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
        />
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | TaskPriority)}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
        >
          <option value="ALL">All Priorities</option>
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              Priority: {TASK_PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {TASK_STATUSES.map((columnStatus) => {
          const columnTasks = tasksByStatus[columnStatus];
          const isDropTarget = dragOverStatus === columnStatus;

          return (
            <div
              key={columnStatus}
              onDragOver={(e) => handleDragOver(e, columnStatus)}
              onDragLeave={() => {
                if (dragOverStatus === columnStatus) {
                  setDragOverStatus(null);
                }
              }}
              onDrop={(e) => handleDrop(e, columnStatus)}
              className={`flex min-h-[420px] flex-col rounded-2xl border border-t-4 bg-zinc-100/70 p-3 transition ${
                COLUMN_ACCENT_STYLES[columnStatus]
              } ${isDropTarget ? 'border-zinc-900 bg-zinc-200/70' : 'border-zinc-200'}`}
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <h2 className="text-sm font-semibold text-zinc-900">
                  {TASK_STATUS_LABELS[columnStatus]}
                </h2>
                <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-zinc-600 shadow-xs">
                  {columnTasks.length}
                </span>
              </div>

              <div className="flex flex-1 flex-col gap-3">
                {columnTasks.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-400">
                    {isDropTarget ? 'Drop task here' : 'No tasks'}
                  </div>
                ) : (
                  columnTasks.map((task) => {
                    const canMove = canManage || task.assigneeId === currentUserId;
                    const isPending = Boolean(pendingTaskIds[task.id]);
                    const overdue = isTaskOverdue(task.dueDate, task.status);

                    return (
                      <div
                        key={task.id}
                        draggable={canMove}
                        onDragStart={(e) => handleDragStart(e, task)}
                        onDragEnd={handleDragEnd}
                        className={`rounded-xl border border-zinc-200 bg-white p-3.5 shadow-xs transition ${
                          canMove ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
                        } ${draggedTaskId === task.id ? 'opacity-50' : 'opacity-100'} ${
                          isPending ? 'ring-1 ring-zinc-400' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/tasks/${task.id}`}
                            className="text-sm font-medium text-zinc-900 hover:underline"
                          >
                            {task.title}
                          </Link>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${TASK_PRIORITY_STYLES[task.priority]}`}
                          >
                            {TASK_PRIORITY_LABELS[task.priority]}
                          </span>
                        </div>

                        <div className="mt-2.5 space-y-1 text-xs text-zinc-500">
                          <p>Assignee: {task.assignee ? task.assignee.name : 'Unassigned'}</p>
                          <p className={overdue ? 'font-medium text-red-600' : ''}>
                            Due: {formatTaskDate(task.dueDate)}
                            {overdue ? ' (Overdue)' : ''}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5">
                          <span className="text-[11px] text-zinc-400">
                            {task.commentCount}{' '}
                            {task.commentCount === 1 ? 'comment' : 'comments'}
                          </span>

                          {canMove && (
                            <select
                              aria-label={`Move ${task.title} to status`}
                              disabled={isPending}
                              value={task.status}
                              onChange={(e) =>
                                void moveTaskToStatus(task.id, e.target.value as TaskStatus)
                              }
                              className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-700 focus:border-zinc-900 focus:outline-none"
                            >
                              {TASK_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {TASK_STATUS_LABELS[s]}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
