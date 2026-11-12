import { guarded } from '@/lib/api';
import { Clearance } from '@/lib/rbac';
import { backupDatabase } from '@/lib/backup';

export const POST = guarded(Clearance.Admin, async () => ({ path: await backupDatabase() }));
