'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { WORKSPACE_ROLES, type WorkspaceRole } from '@/lib/validations/workspace';

export type WorkspaceMemberItem = {
  id: string;
  userId: string;
  role: WorkspaceRole;
  user: {
    id: string;
    name: string;
    email: string;
  };
};

export function WorkspaceMembersClient({
  workspaceId,
  currentUserId,
  isAdmin,
  initialMembers,
}: {
  workspaceId: string;
  currentUserId: string;
  isAdmin: boolean;
  initialMembers: WorkspaceMemberItem[];
}) {
  const router = useRouter();
  const [members, setMembers] = useState<WorkspaceMemberItem[]>(initialMembers);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<WorkspaceRole>('MEMBER');
  const [error, setError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  async function handleAddMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsAdding(true);

    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, role }),
      });

      const payload = (await response.json()) as {
        data?: { member: WorkspaceMemberItem };
        error?: { message?: string };
      };

      if (!response.ok || !payload.data) {
        setError(payload.error?.message || 'Failed to add member');
        return;
      }

      setMembers((prev) => [...prev, payload.data!.member]);
      setEmail('');
      setRole('MEMBER');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setIsAdding(false);
    }
  }

  async function handleRoleChange(memberId: string, newRole: WorkspaceRole) {
    setError(null);
    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/members/${memberId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      });

      const payload = (await response.json()) as {
        data?: { member: WorkspaceMemberItem };
        error?: { message?: string };
      };

      if (!response.ok || !payload.data) {
        setError(payload.error?.message || 'Failed to update role');
        return;
      }

      setMembers((prev) =>
        prev.map((m) => (m.id === memberId ? payload.data!.member : m)),
      );
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    }
  }

  async function handleRemove(memberId: string) {
    setError(null);
    try {
      const response = await fetch(`/api/workspaces/${workspaceId}/members/${memberId}`, {
        method: 'DELETE',
      });

      const payload = (await response.json()) as {
        error?: { message?: string };
      };

      if (!response.ok) {
        setError(payload.error?.message || 'Failed to remove member');
        return;
      }

      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {isAdmin && (
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-zinc-900">Add Member</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Add an existing Taskora user to this workspace by email address.
          </p>

          <form onSubmit={handleAddMember} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@example.com"
              className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as WorkspaceRole)}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
            >
              {WORKSPACE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={isAdding}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
            >
              {isAdding ? 'Adding...' : 'Add Member'}
            </button>
          </form>
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-zinc-200 text-left text-sm">
          <thead className="bg-zinc-50 text-xs font-medium uppercase text-zinc-500">
            <tr>
              <th className="px-6 py-3">Member</th>
              <th className="px-6 py-3">Role</th>
              {isAdmin && <th className="px-6 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {members.map((member) => (
              <tr key={member.id}>
                <td className="px-6 py-4">
                  <div className="font-medium text-zinc-900">
                    {member.user.name}
                    {member.userId === currentUserId && (
                      <span className="ml-2 text-xs text-zinc-500">(You)</span>
                    )}
                  </div>
                  <div className="text-xs text-zinc-500">{member.user.email}</div>
                </td>
                <td className="px-6 py-4">
                  {isAdmin ? (
                    <select
                      aria-label={`Role for ${member.user.name}`}
                      value={member.role}
                      onChange={(e) =>
                        handleRoleChange(member.id, e.target.value as WorkspaceRole)
                      }
                      className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-900"
                    >
                      {WORKSPACE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
                      {member.role}
                    </span>
                  )}
                </td>
                {isAdmin && (
                  <td className="px-6 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleRemove(member.id)}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
