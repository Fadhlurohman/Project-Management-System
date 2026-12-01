import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { changePasswordSchema } from '@/lib/validations/auth';
import { handleZodError, jsonError, jsonOk } from '@/lib/api-response';

export async function PATCH(request: NextRequest) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return jsonError('UNAUTHORIZED', 'Authentication required', 401);
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('INVALID_JSON', 'Invalid JSON request body', 400);
  }

  const parsed = changePasswordSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { currentPassword, newPassword } = parsed.data;

  try {
    const userWithHash = await db.orm.public.User.select('id', 'passwordHash')
      .where({ id: currentUser.id })
      .first();

    if (!userWithHash) {
      return jsonError('NOT_FOUND', 'User not found', 404);
    }

    const isValid = await verifyPassword(currentPassword, userWithHash.passwordHash);
    if (!isValid) {
      return jsonError('INVALID_PASSWORD', 'Current password is incorrect', 400);
    }

    const newPasswordHash = await hashPassword(newPassword);
    await db.orm.public.User.where({ id: currentUser.id }).update({
      passwordHash: newPasswordHash,
    });

    return jsonOk({ message: 'Password updated successfully' });
  } catch (err) {
    console.error('Change password error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to update password', 500);
  }
}
