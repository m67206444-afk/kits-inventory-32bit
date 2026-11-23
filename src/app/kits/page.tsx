import { loadKitRows } from '@/lib/kitList';
import { parseStatusFilter } from '@/lib/kitFilters';
import { loadCatalog } from '@/lib/catalog.server';
import AppShell from '@/components/AppShell';
import KitList from '@/components/KitList';

export const dynamic = 'force-dynamic';

export default async function KitsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filter = parseStatusFilter((await searchParams).status);
  const [rows, catalog] = await Promise.all([loadKitRows(filter), loadCatalog()]);
  return (
    <AppShell>
      <KitList rows={rows} filter={filter} catalog={catalog} />
    </AppShell>
  );
}
