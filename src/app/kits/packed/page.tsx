import { loadPackedKits } from '@/lib/kits';
import { loadCatalog } from '@/lib/catalog.server';
import AppShell from '@/components/AppShell';
import PackedList from '@/components/PackedList';

export const dynamic = 'force-dynamic';

export default async function PackedPage() {
  const [rows, catalog] = await Promise.all([loadPackedKits(), loadCatalog()]);
  return (
    <AppShell>
      <PackedList rows={rows} catalog={catalog} />
    </AppShell>
  );
}
