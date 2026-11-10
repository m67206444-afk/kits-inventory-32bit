import { prisma } from './prisma';
import type { UserDTO } from './types';

export async function listUsers(): Promise<UserDTO[]> {
  const users = await prisma.user.findMany({ orderBy: [{ clearance: 'desc' }, { username: 'asc' }] });
  return users.map((u) => ({
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    roleTitle: u.roleTitle,
    clearance: u.clearance,
    active: u.active,
    createdAt: u.createdAt.toISOString(),
  }));
}
