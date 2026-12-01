import type { TaskPriority, TaskStatus } from '@/lib/validations/task';

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  REVIEW: 'Review',
  DONE: 'Done',
};

export const TASK_STATUS_STYLES: Record<TaskStatus, string> = {
  TODO: 'bg-zinc-100 text-zinc-700',
  IN_PROGRESS: 'bg-blue-100 text-blue-800',
  REVIEW: 'bg-purple-100 text-purple-800',
  DONE: 'bg-emerald-100 text-emerald-800',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: 'Rendah',
  MEDIUM: 'Sedang',
  HIGH: 'Tinggi',
};

export const TASK_PRIORITY_STYLES: Record<TaskPriority, string> = {
  LOW: 'bg-zinc-100 text-zinc-600',
  MEDIUM: 'bg-amber-100 text-amber-800',
  HIGH: 'bg-red-100 text-red-700',
};

export function formatTaskDate(iso: string | null): string {
  if (!iso) return 'Tidak ada deadline';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Tidak ada deadline';
  return date.toLocaleDateString('id-ID', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
