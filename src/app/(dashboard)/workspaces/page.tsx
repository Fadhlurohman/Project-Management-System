import { Suspense } from 'react';
import { db } from '@/lib/prisma';
import { requireCurrentUser } from '@/lib/auth/dal';
import {
  WorkspaceListClient,
  type WorkspaceSummary,
} from '@/features/workspaces/WorkspaceListClient';

async function WorkspacesContent() {
  const user = await requireCurrentUser();

  const rows = await db.orm.public.Workspace.where((w) =>
    w.members.some((m) => m.userId.eq(user.id)),
  )
    .select('id', 'name', 'description', 'createdAt')
    .include('members', (m) => m.select('userId', 'role'))
    .orderBy((w) => w.createdAt.desc())
    .all();

  const workspaces: WorkspaceSummary[] = rows.map((ws) => {
    const myMembership = ws.members.find((m) => m.userId === user.id);
    return {
      id: ws.id,
      name: ws.name,
      description: ws.description,
      role: myMembership?.role ?? 'MEMBER',
      memberCount: ws.members.length,
    };
  });

  return <WorkspaceListClient initialWorkspaces={workspaces} />;
}

export default function WorkspacesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Workspaces</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Create and manage workspaces for your teams and projects.
        </p>
      </div>

      <Suspense fallback={<div className="text-sm text-zinc-500">Loading workspaces...</div>}>
        <WorkspacesContent />
      </Suspense>
    </div>
  );
}
