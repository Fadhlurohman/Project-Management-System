import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth/dal';
import { setSessionCookie } from '@/lib/auth/session';
import { updateProfileSchema } from '@/lib/validations/auth';
import { handleZodError, jsonError, jsonOk } from '@/lib/api-response';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError('UNAUTHORIZED', 'Authentication required', 401);
    }
    return jsonOk({ user });
  } catch (err) {
    console.error('Get profile error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to fetch profile', 500);
  }
}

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

  const parsed = updateProfileSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { name, email } = parsed.data;

  try {
    if (email && email !== currentUser.email) {
      const existing = await db.orm.public.User.select('id').where({ email }).first();
      if (existing && existing.id !== currentUser.id) {
        return jsonError('EMAIL_TAKEN', 'An account with this email already exists', 409);
      }
    }

    const updatedUser = await db.orm.public.User.where({ id: currentUser.id })
      .select('id', 'name', 'email', 'createdAt', 'updatedAt')
      .update({
        ...(name !== undefined ? { name } : {}),
        ...(email !== undefined ? { email } : {}),
      });

    if (!updatedUser) {
      return jsonError('NOT_FOUND', 'User not found', 404);
    }

    if (email && email !== currentUser.email) {
      await setSessionCookie({ id: updatedUser.id, email: updatedUser.email });
    }

    return jsonOk({ user: updatedUser });
  } catch (err) {
    console.error('Update profile error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to update profile', 500);
  }
}
