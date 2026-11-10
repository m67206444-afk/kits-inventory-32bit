import { cookies } from 'next/headers';
import { prisma } from './prisma';
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signToken, verifyToken } from './token';

export type SessionUser = {
  id: string;
  username: string;
  fullName: string;
  roleTitle: string;
  clearance: number;
};

export async function startSession(userId: string): Promise<void> {
  const token = await signToken(userId);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

/** Resolves the signed-in user from the database so role changes and deactivation apply immediately. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const userId = await verifyToken(store.get(SESSION_COOKIE)?.value);
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, username: true, fullName: true, roleTitle: true, clearance: true, active: true },
  });
  if (!user || !user.active) return null;
  const { active: _active, ...rest } = user;
  return rest;
}
