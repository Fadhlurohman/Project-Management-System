import { db } from '@/lib/prisma';
import { getProjectWithAccess, type ProjectAccessResult } from '@/lib/auth/project-rbac';
import type { TaskPriority, TaskStatus } from '@/lib/validations/task';

export type TaskRecord = {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  createdById: string;
  dueDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type TaskAccessResult =
  | { status: 'NOT_FOUND' }
  | { status: 'FORBIDDEN'; reason: string }
  | {
      status: 'OK';
      task: TaskRecord;
      projectAccess: Extract<ProjectAccessResult, { status: 'OK' }>;
      canManageTask: boolean;
      canUpdateStatus: boolean;
    };

/**
 * Verify whether a user can view, update status on, or fully manage a task.
 * - Workspace ADMIN and PROJECT_MANAGER can view and fully manage any task in their workspace.
 * - Workspace MEMBER who is a ProjectMember can view tasks in the project,
 *   and can update status only on tasks assigned to them.
 */
export async function getTaskWithAccess(
  taskId: string,
  userId: string,
): Promise<TaskAccessResult> {
  const task = await db.orm.public.Task.select(
    'id',
    'projectId',
    'title',
    'description',
    'status',
    'priority',
    'assigneeId',
    'createdById',
    'dueDate',
    'createdAt',
    'updatedAt',
  )
    .where({ id: taskId })
    .first();

  if (!task) {
    return { status: 'NOT_FOUND' };
  }

  const projectAccess = await getProjectWithAccess(task.projectId, userId);
  if (projectAccess.status === 'NOT_FOUND') {
    return { status: 'NOT_FOUND' };
  }
  if (projectAccess.status === 'FORBIDDEN') {
    return { status: 'FORBIDDEN', reason: projectAccess.reason };
  }

  const canManageTask = projectAccess.canManage;
  const canUpdateStatus = canManageTask || task.assigneeId === userId;

  return {
    status: 'OK',
    task,
    projectAccess,
    canManageTask,
    canUpdateStatus,
  };
}
