import { Suspense } from 'react';
import { db } from '@/lib/prisma';
import { requireCurrentUser } from '@/lib/auth/dal';
import { MyTasksClient } from '@/features/tasks/MyTasksClient';

async function MyTasksContent() {
  const user = await requireCurrentUser();

  const rows = await db.orm.public.Task.select(
    'id',
    'projectId',
    'title',
    'status',
    'priority',
    'dueDate',
  )
    .where({ assigneeId: user.id })
    .include('project', (p) =>
      p
        .select('id', 'name')
        .include('workspace', (w) => w.select('id', 'name')),
    )
    .include('comments', (c) => c.select('id'))
    .orderBy((t) => t.createdAt.desc())
    .all();

  const initialTasks = rows.map((t) => ({
    id: t.id,
    projectId: t.projectId,
    title: t.title,
    status: t.status,
    priority: t.priority,
    dueDate: t.dueDate ? t.dueDate.toISOString() : null,
    project: t.project ?? null,
    commentCount: t.comments.length,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">My Tasks</h1>
        <p className="mt-1 text-sm text-zinc-600">
          All tasks assigned to you across your workspaces and projects.
        </p>
      </div>

      <MyTasksClient initialTasks={initialTasks} />
    </div>
  );
}

export default function MyTasksPage() {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-500">Loading your tasks...</div>}>
      <MyTasksContent />
    </Suspense>
  );
}
