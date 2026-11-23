import { prisma } from '@/lib/prisma';
import { route, readJson } from '@/lib/api';
import { kitActionSchema } from '@/lib/validation';
import { applyKitAction, deletePackedKit } from '@/lib/kits';
import type { KitEventDTO } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const GET = route<{ id: string }>(async ({ params }) => {
  const events = await prisma.kitEvent.findMany({
    where: { kitId: params.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const result: KitEventDTO[] = events.map((e) => ({
    id: e.id,
    type: e.type,
    fromSlot: e.fromSlot,
    toSlot: e.toSlot,
    note: e.note,
    actor: e.actor,
    createdAt: e.createdAt.toISOString(),
  }));
  return { events: result };
});

export const POST = route<{ id: string }>(async ({ req, params }) => {
  const input = kitActionSchema.parse(await readJson(req));
  await applyKitAction(params.id, input);
  return { ok: true };
});

/** Deletes a row from the "packed for evacuation" list. Kits still on the map use the 'remove' action instead. */
export const DELETE = route<{ id: string }>(async ({ params }) => {
  await deletePackedKit(params.id);
  return { ok: true };
});
