import { NextRequest } from 'next/server';
import { db } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth/password';
import { setSessionCookie } from '@/lib/auth/session';
import { registerSchema } from '@/lib/validations/auth';
import { handleZodError, jsonCreated, jsonError } from '@/lib/api-response';

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonError('INVALID_JSON', 'Invalid JSON request body', 400);
  }

  const parsed = registerSchema.safeParse(rawBody);
  if (!parsed.success) {
    return handleZodError(parsed.error);
  }

  const { name, email, password } = parsed.data;

  try {
    const existing = await db.orm.public.User.select('id').where({ email }).first();
    if (existing) {
      return jsonError('EMAIL_TAKEN', 'An account with this email already exists', 409);
    }

    const passwordHash = await hashPassword(password);

    const user = await db.orm.public.User.select(
      'id',
      'name',
      'email',
      'createdAt',
      'updatedAt',
    ).create({
      name,
      email,
      passwordHash,
    });

    await setSessionCookie({ id: user.id, email: user.email });

    return jsonCreated({ user });
  } catch (err) {
    console.error('Register error:', err);
    return jsonError('INTERNAL_ERROR', 'Failed to register account', 500);
  }
}
