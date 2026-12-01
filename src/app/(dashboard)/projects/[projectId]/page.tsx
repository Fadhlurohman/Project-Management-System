import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { db } from '@/lib/prisma';
import { requireCurrentUser } from '@/lib/auth/dal';
import { getProjectWithAccess } from '@/lib/auth/project-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { ProjectDetailClient } from '@/features/projects/ProjectDetailClient';
import { ProjectTasksClient } from '@/features/tasks/ProjectTasksClient';

async function ProjectDetailContent({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  if (!uuidParamSchema.safeParse(projectId).success) {
    notFound();
  }

  const user = await requireCurrentUser();
  const access = await getProjectWithAccess(projectId, user.id);

  if (access.status !== 'OK') {
    notFound();
  }

  const detailed = await db.orm.public.Project.select(
    'id',
    'workspaceId',
    'name',
    'description',
    'status',
    'startDate',
    'dueDate',
  )
    .where({ id: projectId })
    .include('workspace', (w) => w.select('id', 'name'))
    .include('createdBy', (u) => u.select('id', 'name', 'email'))
    .include('members', (m) =>
      m
        .select('id', 'projectId', 'userId', 'joinedAt')
        .include('user', (u) => u.select('id', 'name', 'email'))
        .orderBy((pm) => pm.joinedAt.asc()),
    )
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

  const workspaceMembersRows = access.canManage
    ? await db.orm.public.WorkspaceMember.select('userId', 'role')
        .where({ workspaceId: detailed.workspaceId })
        .include('user', (u) => u.select('id', 'name', 'email'))
        .orderBy((m) => m.joinedAt.asc())
        .all()
    : [];

  const workspaceMembers = workspaceMembersRows
    .filter((wm) => wm.user !== null)
    .map((wm) => ({
      userId: wm.userId,
      name: wm.user!.name,
      email: wm.user!.email,
      role: wm.role,
    }));

  const initialMembers = detailed.members
    .filter((m) => m.user !== null)
    .map((m) => ({
      id: m.id,
      projectId: m.projectId,
      userId: m.userId,
      joinedAt: m.joinedAt.toISOString(),
      user: m.user!,
    }));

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

  const projectAssigneeOptions = initialMembers.map((m) => ({
    userId: m.userId,
    name: m.user.name,
    email: m.user.email,
  }));

  return (
    <div className="space-y-6">
      <ProjectDetailClient
        initialProject={{
          id: detailed.id,
          workspaceId: detailed.workspaceId,
          workspaceName: detailed.workspace.name,
          name: detailed.name,
          description: detailed.description,
          status: detailed.status,
          startDate: detailed.startDate ? detailed.startDate.toISOString() : null,
          dueDate: detailed.dueDate ? detailed.dueDate.toISOString() : null,
          createdBy: detailed.createdBy ?? null,
          taskCount: detailed.tasks.length,
        }}
        initialMembers={initialMembers}
        workspaceMembers={workspaceMembers}
        canManage={access.canManage}
      />

      <ProjectTasksClient
        projectId={detailed.id}
        currentUserId={user.id}
        canManage={access.canManage}
        initialTasks={initialTasks}
        projectMembers={projectAssigneeOptions}
      />
    </div>
  );
}

export default function ProjectDetailPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-500">Loading project...</div>}>
      <ProjectDetailContent params={params} />
    </Suspense>
  );
}
