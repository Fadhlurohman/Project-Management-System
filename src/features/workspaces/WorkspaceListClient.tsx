'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { WorkspaceRole } from '@/lib/validations/workspace';

export type WorkspaceSummary = {
  id: string;
  name: string;
  description: string | null;
  role: WorkspaceRole;
  memberCount: number;
};

const ROLE_BADGE_STYLES: Record<WorkspaceRole, string> = {
  ADMIN: 'bg-zinc-900 text-white',
  PROJECT_MANAGER: 'bg-blue-100 text-blue-800',
  MEMBER: 'bg-zinc-100 text-zinc-700',
};

export function WorkspaceListClient({
  initialWorkspaces,
}: {
  initialWorkspaces: WorkspaceSummary[];
}) {
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>(initialWorkspaces);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsCreating(true);

    try {
      const response = await fetch('/api/workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description: description.trim() ? description.trim() : null,
        }),
      });

      const payload = (await response.json()) as {
        data?: { workspace: WorkspaceSummary };
        error?: { message?: string };
      };

      if (!response.ok || !payload.data) {
        setError(payload.error?.message || 'Gagal membuat workspace');
        return;
      }

      setWorkspaces((prev) => [payload.data!.workspace, ...prev]);
      setName('');
      setDescription('');
      router.refresh();
    } catch {
      setError('Terjadi kesalahan jaringan. Silakan coba lagi.');
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-3">
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm lg:col-span-1">
        <h2 className="text-lg font-semibold text-zinc-900">Buat Workspace</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Anda otomatis menjadi Admin pada setiap workspace yang Anda buat.
        </p>

        <form onSubmit={handleCreate} className="mt-4 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="ws-name" className="block text-sm font-medium text-zinc-700">
              Nama Workspace
            </label>
            <input
              id="ws-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="mis. Tim Engineering"
              className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
            />
          </div>

          <div>
            <label htmlFor="ws-description" className="block text-sm font-medium text-zinc-700">
              Deskripsi (opsional)
            </label>
            <textarea
              id="ws-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Untuk apa workspace ini?"
              className="mt-1 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
            />
          </div>

          <button
            type="submit"
            disabled={isCreating}
            className="w-full rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
          >
            {isCreating ? 'Membuat...' : 'Buat Workspace'}
          </button>
        </form>
      </section>

      <section className="space-y-4 lg:col-span-2">
        {workspaces.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-600">
            You are not a member of any workspace yet. Create one to get started.
          </div>
        ) : (
          workspaces.map((ws) => (
            <div
              key={ws.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2.5">
                  <Link
                    href={`/workspaces/${ws.id}`}
                    className="text-lg font-semibold text-zinc-900 hover:underline"
                  >
                    {ws.name}
                  </Link>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${ROLE_BADGE_STYLES[ws.role]}`}
                  >
                    {ws.role}
                  </span>
                </div>
                {ws.description && (
                  <p className="mt-1 text-sm text-zinc-600">{ws.description}</p>
                )}
                <p className="mt-2 text-xs text-zinc-500">
                  {ws.memberCount} {ws.memberCount === 1 ? 'member' : 'members'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href={`/workspaces/${ws.id}/members`}
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
                >
                  Members
                </Link>
                {ws.role === 'ADMIN' && (
                  <Link
                    href={`/workspaces/${ws.id}/settings`}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
                  >
                    Settings
                  </Link>
                )}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
