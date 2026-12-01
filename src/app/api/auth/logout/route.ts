import { clearSessionCookie } from '@/lib/auth/session';
import { jsonError, jsonOk } from '@/lib/api-response';

export async function POST() {
  try {
    await clearSessionCookie();
    return jsonOk({ message: 'Logged out successfully' });
  } catch (err) {
    console.error('Logout error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to log out', 500);
  }
}
