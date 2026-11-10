import { prisma } from '@/lib/prisma';
import { guarded, HttpError, readJson } from '@/lib/api';
import { Clearance } from '@/lib/rbac';
import { kitActionSchema } from '@/lib/validation';
import { applyKitAction } from '@/lib/kits';
import type { KitEventDTO } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const GET = guarded<{ id: string }>(Clearance.View, async ({ params }) => {
  const events = await prisma.kitEvent.findMany({
    where: { kitId: params.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: { user: { select: { fullName: true } } },
  });
  const result: KitEventDTO[] = events.map((e) => ({
    id: e.id,
    type: e.type,
    fromSlot: e.fromSlot,
    toSlot: e.toSlot,
    note: e.note,
    user: e.user.fullName,
    createdAt: e.createdAt.toISOString(),
  }));
  return { events: result };
});

export const POST = guarded<{ id: string }>(Clearance.Operate, async ({ user, req, params }) => {
  const input = kitActionSchema.parse(await readJson(req));
  await applyKitAction(user.id, params.id, input);
  return { ok: true };
});

export const DELETE = guarded<{ id: string }>(Clearance.Operate, async () => {
  throw new HttpError(405, 'השתמש בפעולת הסרה');
});
