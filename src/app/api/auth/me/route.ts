import { guarded } from '@/lib/api';
import { Clearance } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export const GET = guarded(Clearance.Basic, async ({ user }) => ({
  fullName: user.fullName,
  roleTitle: user.roleTitle,
  clearance: user.clearance,
}));
