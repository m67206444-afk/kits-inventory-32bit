import { prisma } from '@/lib/prisma';
import { route } from '@/lib/api';
import { loadSlots } from '@/lib/slots';

export const dynamic = 'force-dynamic';

export const GET = route(async () => ({ slots: await loadSlots(prisma) }));
