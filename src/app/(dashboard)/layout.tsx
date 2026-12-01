import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { requireCurrentUser } from '@/lib/auth/dal';
import { LogoutButton } from '@/features/auth/LogoutButton';

async function DashboardHeader() {
  const user = await requireCurrentUser();

  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="text-lg font-bold tracking-tight text-zinc-900">
            Taskora
          </Link>
          <nav className="hidden items-center gap-4 text-sm font-medium text-zinc-600 sm:flex">
            <Link href="/dashboard" className="transition hover:text-zinc-900">
              Dashboard
            </Link>
            <Link href="/workspaces" className="transition hover:text-zinc-900">
              Workspaces
            </Link>
            <Link href="/tasks" className="transition hover:text-zinc-900">
              Tugas Saya
            </Link>
            <Link href="/settings" className="transition hover:text-zinc-900">
              Settings
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <span className="hidden text-sm text-zinc-600 sm:inline">{user.name}</span>
          <LogoutButton />
        </div>
      </div>

      <nav className="flex items-center gap-4 overflow-x-auto border-t border-zinc-100 px-4 py-2 text-sm font-medium text-zinc-600 sm:hidden">
        <Link href="/dashboard" className="whitespace-nowrap transition hover:text-zinc-900">
          Dashboard
        </Link>
        <Link href="/workspaces" className="whitespace-nowrap transition hover:text-zinc-900">
          Workspaces
        </Link>
        <Link href="/tasks" className="whitespace-nowrap transition hover:text-zinc-900">
          Tugas Saya
        </Link>
        <Link href="/settings" className="whitespace-nowrap transition hover:text-zinc-900">
          Settings
        </Link>
      </nav>
    </header>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-zinc-50">
      <Suspense
        fallback={
          <header className="h-16 border-b border-zinc-200 bg-white px-6">
            <div className="mx-auto flex h-full max-w-6xl items-center text-sm text-zinc-400">
              Memuat Taskora...
            </div>
          </header>
        }
      >
        <DashboardHeader />
      </Suspense>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
