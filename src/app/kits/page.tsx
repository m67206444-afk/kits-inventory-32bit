import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { Clearance } from '@/lib/rbac';
import { loadKitRows } from '@/lib/kitList';
import { parseStatusFilter } from '@/lib/kitFilters';
import AppShell from '@/components/AppShell';
import KitList from '@/components/KitList';

export const dynamic = 'force-dynamic';

export default async function KitsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.clearance < Clearance.View) redirect('/');
  const filter = parseStatusFilter((await searchParams).status);
  return (
    <AppShell user={user}>
      <KitList rows={await loadKitRows(filter)} filter={filter} />
    </AppShell>
  );
}
