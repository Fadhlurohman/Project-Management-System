import { redirect } from 'next/navigation';
import { db } from '@/lib/prisma';
import { getSession } from './session';

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Fetch the currently authenticated user from the database (without passwordHash).
 * Returns null when unauthenticated or when the user no longer exists.
 */
export async function getCurrentUser(): Promise<PublicUser | null> {
  const session = await getSession();
  if (!session) {
    return null;
  }

  const user = await db.orm.public.User.select(
    'id',
    'name',
    'email',
    'createdAt',
    'updatedAt',
  )
    .where({ id: session.userId })
    .first();

  return user ?? null;
}

/**
 * Require an authenticated user in Server Components; redirects to /login otherwise.
 */
export async function requireCurrentUser(): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }
  return user;
}
