import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { verifyPassword } from '@/lib/auth/password';
import { setSessionCookie } from '@/lib/auth/session';
import { loginSchema } from '@/lib/validations/auth';
import { handleZodError, jsonError, jsonOk } from '@/lib/api-response';

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('INVALID_JSON', 'Invalid JSON request body', 400);
  }

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { email, password } = parsed.data;

  try {
    const user = await db.orm.public.User.select(
      'id',
      'name',
      'email',
      'passwordHash',
      'createdAt',
      'updatedAt',
    )
      .where({ email })
      .first();

    if (!user) {
      return jsonError('INVALID_CREDENTIALS', 'Invalid email or password', 401);
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      return jsonError('INVALID_CREDENTIALS', 'Invalid email or password', 401);
    }

    await setSessionCookie({ id: user.id, email: user.email });

    const { passwordHash: _ignored, ...publicUser } = user;
    void _ignored;

    return jsonOk({ user: publicUser });
  } catch (err) {
    console.error('Login error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to sign in', 500);
  }
}
