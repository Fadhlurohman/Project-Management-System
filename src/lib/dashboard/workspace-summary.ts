import { db } from '@/lib/prisma';
import type { WorkspaceRole } from '@/lib/validations/workspace';
import type { ProjectStatus } from '@/lib/validations/project';
import type { TaskPriority, TaskStatus } from '@/lib/validations/task';

export type WorkspaceDashboardSummary = {
  stats: {
    totalProjects: number;
    inProgressProjects: number;
    completedProjects: number;
    myTasksCount: number;
    totalScopedTasks: number;
  };
  projectsByStatus: Record<ProjectStatus, number>;
  tasksByStatus: Record<TaskStatus, number>;
  deadlineTasks: Array<{
    id: string;
    title: string;
    status: TaskStatus;
    priority: TaskPriority;
    dueDate: Date;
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
    entityType: string;
    entityId: string;
    description: string;
    createdAt: Date;
    user: {
      id: string;
      name: string;
      email: string;
    } | null;
  }>;
};

/**
 * Compute workspace dashboard statistics, upcoming/overdue deadlines, and recent activities
 * scoped to the user's workspace role.
 */
export async function getWorkspaceDashboardSummary(
  workspaceId: string,
  userId: string,
  role: WorkspaceRole,
): Promise<WorkspaceDashboardSummary> {
  let projectQuery = db.orm.public.Project.where({ workspaceId });
  if (role === 'MEMBER') {
    projectQuery = projectQuery.where((p) => p.members.some((m) => m.userId.eq(userId)));
  }

  const projects = await projectQuery
    .select('id', 'name', 'status')
    .include('tasks', (t) =>
      t
        .select('id', 'title', 'status', 'priority', 'assigneeId', 'dueDate')
        .include('assignee', (u) => u.select('id', 'name')),
    )
    .all();

  const projectsByStatus: Record<ProjectStatus, number> = {
    PLANNING: 0,
    IN_PROGRESS: 0,
    COMPLETED: 0,
    ON_HOLD: 0,
  };

  const tasksByStatus: Record<TaskStatus, number> = {
    TODO: 0,
    IN_PROGRESS: 0,
    REVIEW: 0,
    DONE: 0,
  };

  let myTasksCount = 0;
  let totalScopedTasks = 0;

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const sevenDaysFromNow = new Date(todayStart);
  sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);
  sevenDaysFromNow.setHours(23, 59, 59, 999);

  const deadlineCandidates: WorkspaceDashboardSummary['deadlineTasks'] = [];

  for (const project of projects) {
    projectsByStatus[project.status] += 1;

    for (const task of project.tasks) {
      const isMine = task.assigneeId === userId;
      if (isMine) {
        myTasksCount += 1;
      }

      // ADMIN / PROJECT_MANAGER see all workspace tasks; MEMBER sees tasks assigned to them.
      const inScope = role !== 'MEMBER' || isMine;
      if (!inScope) continue;

      totalScopedTasks += 1;
      tasksByStatus[task.status] += 1;

      if (task.status !== 'DONE' && task.dueDate) {
        if (task.dueDate.getTime() <= sevenDaysFromNow.getTime()) {
          deadlineCandidates.push({
            id: task.id,
            title: task.title,
            status: task.status,
            priority: task.priority,
            dueDate: task.dueDate,
            isOverdue: task.dueDate.getTime() < todayStart.getTime(),
            project: {
              id: project.id,
              name: project.name,
            },
            assignee: task.assignee ?? null,
          });
        }
      }
    }
  }

  deadlineCandidates.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  const deadlineTasks = deadlineCandidates.slice(0, 10);

  const recentActivities = await db.orm.public.ActivityLog.select(
    'id',
    'action',
    'entityType',
    'entityId',
    'description',
    'createdAt',
  )
    .where({ workspaceId })
    .include('user', (u) => u.select('id', 'name', 'email'))
    .orderBy((a) => a.createdAt.desc())
    .limit(10)
    .all();

  return {
    stats: {
      totalProjects: projects.length,
      inProgressProjects: projectsByStatus.IN_PROGRESS,
      completedProjects: projectsByStatus.COMPLETED,
      myTasksCount,
      totalScopedTasks,
    },
    projectsByStatus,
    tasksByStatus,
    deadlineTasks,
    recentActivities,
  };
}
