import { prisma } from '@/lib/prisma';
import { loadSlots } from '@/lib/slots';
import { loadCatalog } from '@/lib/catalog.server';
import AppShell from '@/components/AppShell';
import FloorPlan from '@/components/FloorPlan';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [slots, catalog] = await Promise.all([loadSlots(prisma), loadCatalog()]);
  return (
    <AppShell>
      <FloorPlan initialSlots={slots} catalog={catalog} />
    </AppShell>
  );
}
