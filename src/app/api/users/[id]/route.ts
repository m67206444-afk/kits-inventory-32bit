import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { guarded, HttpError, readJson } from '@/lib/api';
import { Clearance } from '@/lib/rbac';
import { updateUserSchema } from '@/lib/validation';

export const PATCH = guarded<{ id: string }>(Clearance.Admin, async ({ user, req, params }) => {
  const input = updateUserSchema.parse(await readJson(req));
  const target = await prisma.user.findUnique({ where: { id: params.id } });
  if (!target) throw new HttpError(404, 'המשתמש לא נמצא');

  const isSelf = target.id === user.id;
  if (isSelf && input.clearance !== undefined && input.clearance !== target.clearance) {
    throw new HttpError(400, 'לא ניתן לשנות את ההרשאה של המשתמש המחובר');
  }
  if (isSelf && input.active === false) {
    throw new HttpError(400, 'לא ניתן להשבית את המשתמש המחובר');
  }

  const losesAdmin =
    target.clearance === Clearance.Admin &&
    target.active &&
    ((input.clearance !== undefined && input.clearance < Clearance.Admin) || input.active === false);
  if (losesAdmin) {
    const otherAdmins = await prisma.user.count({
      where: { clearance: Clearance.Admin, active: true, id: { not: target.id } },
    });
    if (otherAdmins === 0) throw new HttpError(400, 'חייב להישאר לפחות אדמין פעיל אחד');
  }

  await prisma.user.update({
    where: { id: target.id },
    data: {
      fullName: input.fullName,
      roleTitle: input.roleTitle,
      clearance: input.clearance,
      active: input.active,
      passwordHash: input.password ? await bcrypt.hash(input.password, 12) : undefined,
    },
  });
  return { ok: true };
});
