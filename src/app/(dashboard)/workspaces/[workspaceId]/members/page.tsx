import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { db } from '@/lib/prisma';
import { requireCurrentUser } from '@/lib/auth/dal';
import { getWorkspaceMembership } from '@/lib/auth/workspace-rbac';
import { uuidParamSchema } from '@/lib/validations/workspace';
import { WorkspaceMembersClient } from '@/features/workspaces/WorkspaceMembersClient';

async function WorkspaceMembersContent({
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

  const members = (
    await db.orm.public.WorkspaceMember.select('id', 'userId', 'role')
      .where({ workspaceId })
      .include('user', (u) => u.select('id', 'name', 'email'))
      .orderBy((m) => m.joinedAt.asc())
      .all()
  ).flatMap((m) => (m.user ? [{ id: m.id, userId: m.userId, role: m.role, user: m.user }] : []));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link
            href={`/workspaces/${workspace.id}`}
            className="text-xs font-medium text-zinc-500 hover:text-zinc-900"
          >
            &larr; Back to {workspace.name}
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900">Team Members</h1>
        </div>
      </div>

      <WorkspaceMembersClient
        workspaceId={workspace.id}
        currentUserId={user.id}
        isAdmin={membership.role === 'ADMIN'}
        initialMembers={members}
      />
    </div>
  );
}

export default function WorkspaceMembersPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-500">Loading members...</div>}>
      <WorkspaceMembersContent params={params} />
    </Suspense>
  );
}
