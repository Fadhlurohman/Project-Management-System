import { Suspense } from 'react';
import { LoginForm } from '@/features/auth/LoginForm';

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Masuk ke Taskora</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Kelola workspace, project, dan tugas Anda di satu tempat.
          </p>
        </div>

        <Suspense fallback={<div className="text-sm text-zinc-500">Memuat form...</div>}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
