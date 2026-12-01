import Link from 'next/link';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4">
      <main className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-10 text-center shadow-sm">
        <h1 className="text-3xl font-bold tracking-tight text-zinc-900">Taskora</h1>
        <p className="mt-3 text-base text-zinc-600">
          Centralized project management for teams to organize workspaces, projects, and tasks.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/login"
            className="rounded-lg bg-zinc-900 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className="rounded-lg border border-zinc-300 bg-white px-6 py-2.5 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50"
          >
            Create Account
          </Link>
        </div>
      </main>
    </div>
  );
}
