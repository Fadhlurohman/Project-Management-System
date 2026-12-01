import { RegisterForm } from '@/features/auth/RegisterForm';

export default function RegisterPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
            Buat Akun Taskora
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Mulai atur project dan berkolaborasi bersama tim Anda.
          </p>
        </div>

        <RegisterForm />
      </div>
    </div>
  );
}
