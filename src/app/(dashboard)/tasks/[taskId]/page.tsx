import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { db } from '@/lib/prisma';
import { requireCurrentUser } from '@/lib/auth/dal';
import { getTaskWithAccess } from '@/lib/auth/task-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { TaskDetailClient } from '@/features/tasks/TaskDetailClient';

async function TaskDetailContent({ params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params;
  if (!uuidParamSchema.safeParse(taskId).success) {
    notFound();
  }

  const user = await requireCurrentUser();
  const access = await getTaskWithAccess(taskId, user.id);
  if (access.status !== 'OK') {
    notFound();
  }

  const detailed = await db.orm.public.Task.select(
    'id',
    'projectId',
    'title',
    'description',
    'status',
    'priority',
    'assigneeId',
    'dueDate',
  )
    .where({ id: taskId })
    .include('project', (p) =>
      p
        .select('id', 'name', 'workspaceId')
        .include('workspace', (w) => w.select('id', 'name')),
    )
    .include('assignee', (u) => u.select('id', 'name', 'email'))
    .include('createdBy', (u) => u.select('id', 'name', 'email'))
    .first();

  if (!detailed || !detailed.project || !detailed.project.workspace) {
    notFound();
  }

  const commentsRows = await db.orm.public.Comment.select(
    'id',
    'taskId',
    'userId',
    'content',
    'createdAt',
  )
    .where({ taskId })
    .include('user', (u) => u.select('id', 'name', 'email'))
    .orderBy((c) => c.createdAt.asc())
    .all();

  const projectMembersRows = access.canManageTask
    ? await db.orm.public.ProjectMember.select('userId')
        .where({ projectId: detailed.projectId })
        .include('user', (u) => u.select('id', 'name', 'email'))
        .orderBy((pm) => pm.joinedAt.asc())
        .all()
    : [];

  const projectMembers = projectMembersRows
    .filter((pm) => pm.user !== null)
    .map((pm) => ({
      userId: pm.userId,
      name: pm.user!.name,
      email: pm.user!.email,
    }));

  const initialComments = commentsRows.map((c) => ({
    id: c.id,
    taskId: c.taskId,
    userId: c.userId,
    content: c.content,
    createdAt: c.createdAt.toISOString(),
    user: c.user ?? null,
  }));

  return (
    <TaskDetailClient
      initialTask={{
        id: detailed.id,
        projectId: detailed.projectId,
        projectName: detailed.project.name,
        workspaceId: detailed.project.workspaceId,
        workspaceName: detailed.project.workspace.name,
        title: detailed.title,
        description: detailed.description,
        status: detailed.status,
        priority: detailed.priority,
        assigneeId: detailed.assigneeId,
        dueDate: detailed.dueDate ? detailed.dueDate.toISOString() : null,
        assignee: detailed.assignee ?? null,
        createdBy: detailed.createdBy ?? null,
      }}
      initialComments={initialComments}
      projectMembers={projectMembers}
      currentUserId={user.id}
      canManageTask={access.canManageTask}
      canUpdateStatus={access.canUpdateStatus}
    />
  );
}

export default function TaskDetailPage({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-500">Loading task...</div>}>
      <TaskDetailContent params={params} />
    </Suspense>
  );
}
