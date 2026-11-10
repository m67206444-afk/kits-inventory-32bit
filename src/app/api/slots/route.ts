import { prisma } from '@/lib/prisma';
import { guarded } from '@/lib/api';
import { Clearance } from '@/lib/rbac';
import { loadSlots } from '@/lib/slots';

export const dynamic = 'force-dynamic';

export const GET = guarded(Clearance.View, async () => ({ slots: await loadSlots(prisma) }));
