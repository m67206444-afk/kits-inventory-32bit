import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { guarded, readJson } from '@/lib/api';
import { Clearance } from '@/lib/rbac';
import { createUserSchema } from '@/lib/validation';
import { listUsers } from '@/lib/users';

export const dynamic = 'force-dynamic';

export const GET = guarded(Clearance.Admin, async () => ({ users: await listUsers() }));

export const POST = guarded(Clearance.Admin, async ({ req }) => {
  const input = createUserSchema.parse(await readJson(req));
  const passwordHash = await bcrypt.hash(input.password, 12);
  await prisma.user.create({
    data: {
      username: input.username,
      passwordHash,
      fullName: input.fullName,
      roleTitle: input.roleTitle,
      clearance: input.clearance,
    },
  });
  return { ok: true };
});
