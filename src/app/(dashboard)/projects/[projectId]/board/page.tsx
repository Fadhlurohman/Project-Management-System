import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { db } from '@/lib/prisma';
import { requireCurrentUser } from '@/lib/auth/dal';
import { getProjectWithAccess } from '@/lib/auth/project-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { KanbanBoardClient } from '@/features/tasks/KanbanBoardClient';

async function ProjectBoardContent({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  if (!uuidParamSchema.safeParse(projectId).success) {
    notFound();
  }

  const user = await requireCurrentUser();
  const access = await getProjectWithAccess(projectId, user.id);

  if (access.status !== 'OK') {
    notFound();
  }

  const detailed = await db.orm.public.Project.select('id', 'name', 'workspaceId')
    .where({ id: projectId })
    .include('workspace', (w) => w.select('id', 'name'))
    .include('tasks', (t) =>
      t
        .select('id', 'projectId', 'title', 'description', 'status', 'priority', 'assigneeId', 'dueDate')
        .include('assignee', (u) => u.select('id', 'name', 'email'))
        .include('comments', (c) => c.select('id'))
        .orderBy((task) => task.createdAt.desc()),
    )
    .first();

  if (!detailed || !detailed.workspace) {
    notFound();
  }

  const initialTasks = detailed.tasks.map((t) => ({
    id: t.id,
    projectId: t.projectId,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    assigneeId: t.assigneeId,
    dueDate: t.dueDate ? t.dueDate.toISOString() : null,
    assignee: t.assignee ?? null,
    commentCount: t.comments.length,
  }));

  return (
    <KanbanBoardClient
      projectId={detailed.id}
      projectName={detailed.name}
      workspaceId={detailed.workspaceId}
      workspaceName={detailed.workspace.name}
      currentUserId={user.id}
      canManage={access.canManage}
      initialTasks={initialTasks}
    />
  );
}

export default function ProjectBoardPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-500">Loading Kanban board...</div>}>
      <ProjectBoardContent params={params} />
    </Suspense>
  );
}
