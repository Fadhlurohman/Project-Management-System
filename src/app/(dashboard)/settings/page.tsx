import { Suspense } from 'react';
import { requireCurrentUser } from '@/lib/auth/dal';
import { ProfileSettingsForm } from '@/features/auth/ProfileSettingsForm';

async function SettingsContent() {
  const user = await requireCurrentUser();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Account Settings</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Manage your personal profile and security preferences.
        </p>
      </div>

      <ProfileSettingsForm initialName={user.name} initialEmail={user.email} />
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-500">Loading settings...</div>}>
      <SettingsContent />
    </Suspense>
  );
}
