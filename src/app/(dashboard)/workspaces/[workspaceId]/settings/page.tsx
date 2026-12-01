import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { db } from '@/lib/prisma';
import { requireCurrentUser } from '@/lib/auth/dal';
import { getWorkspaceMembership } from '@/lib/auth/workspace-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { WorkspaceSettingsClient } from '@/features/workspaces/WorkspaceSettingsClient';

async function WorkspaceSettingsContent({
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

  if (membership.role !== 'ADMIN') {
    redirect(`/workspaces/${workspaceId}`);
  }

  const workspace = await db.orm.public.Workspace.select('id', 'name', 'description')
    .where({ id: workspaceId })
    .first();

  if (!workspace) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href={`/workspaces/${workspace.id}`}
          className="text-xs font-medium text-zinc-500 hover:text-zinc-900"
        >
          &larr; Back to {workspace.name}
        </Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900">
          Workspace Settings
        </h1>
      </div>

      <WorkspaceSettingsClient
        workspaceId={workspace.id}
        initialName={workspace.name}
        initialDescription={workspace.description}
      />
    </div>
  );
}

export default function WorkspaceSettingsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-500">Loading settings...</div>}>
      <WorkspaceSettingsContent params={params} />
    </Suspense>
  );
}
