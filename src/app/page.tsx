import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { loadSlots } from '@/lib/slots';
import { Clearance } from '@/lib/rbac';
import AppShell from '@/components/AppShell';
import FloorPlan from '@/components/FloorPlan';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  if (user.clearance < Clearance.View) {
    return (
      <AppShell user={user}>
        <div className="notice-card">
          <h2>אין הרשאת צפייה</h2>
          <p>המשתמש שלך מוגדר בסיווג בסיסי. לקבלת גישה לנתוני המלאי פנה למנהל המערכת.</p>
        </div>
      </AppShell>
    );
  }

  const slots = await loadSlots(prisma);
  return (
    <AppShell user={user}>
      <FloorPlan initialSlots={slots} canOperate={user.clearance >= Clearance.Operate} />
    </AppShell>
  );
}
