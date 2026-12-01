import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { db } from '@/lib/prisma';
import { requireCurrentUser } from '@/lib/auth/dal';
import { getWorkspaceMembership } from '@/lib/auth/workspace-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { ActivityLogClient } from '@/features/activities/ActivityLogClient';

async function WorkspaceActivitiesContent({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  if (!uuidParamSchema.safeParse(workspaceId).success) {
    notFound();
  }

  const user = await requireCurrentUser();
  const membership = await getWorkspaceMembership(workspaceId, user.id);
  if (!membership) {
    notFound();
  }

  const workspace = await db.orm.public.Workspace.select('id', 'name')
    .where({ id: workspaceId })
    .first();

  if (!workspace) {
    notFound();
  }

  const total = await db.orm.public.ActivityLog.where({ workspaceId }).aggregate((agg) => ({
    count: agg.count(),
  }));

  const rows = await db.orm.public.ActivityLog.select(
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
    .limit(20)
    .all();

  const initialActivities = rows.map((a) => ({
    id: a.id,
    action: a.action,
    entityType: a.entityType,
    entityId: a.entityId,
    description: a.description,
    createdAt: a.createdAt.toISOString(),
    user: a.user ?? null,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <Link href="/workspaces" className="hover:text-zinc-900">
              Workspaces
            </Link>
            <span>/</span>
            <Link href={`/workspaces/${workspace.id}`} className="hover:text-zinc-900">
              {workspace.name}
            </Link>
            <span>/</span>
            <span className="font-medium text-zinc-900">Activity Log</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900">
            {workspace.name} — Activity Log
          </h1>
        </div>

        <Link
          href={`/workspaces/${workspace.id}`}
          className="self-start rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 sm:self-auto"
        >
          Back to Workspace
        </Link>
      </div>

      <ActivityLogClient
        workspaceId={workspace.id}
        initialActivities={initialActivities}
        initialTotalPages={Math.ceil(total.count / 20)}
      />
    </div>
  );
}

export default function WorkspaceActivitiesPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-500">Loading activity log...</div>}>
      <WorkspaceActivitiesContent params={params} />
    </Suspense>
  );
}
