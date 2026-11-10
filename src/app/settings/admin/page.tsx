import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { listUsers } from '@/lib/users';
import { Clearance } from '@/lib/rbac';
import AppShell from '@/components/AppShell';
import UserAdmin from '@/components/UserAdmin';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.clearance < Clearance.Admin) redirect('/');

  return (
    <AppShell user={user}>
      <UserAdmin initialUsers={await listUsers()} currentUserId={user.id} />
    </AppShell>
  );
}
