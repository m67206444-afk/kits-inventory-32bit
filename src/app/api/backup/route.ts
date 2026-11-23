import { route } from '@/lib/api';
import { backupDatabase } from '@/lib/backup';

export const POST = route(async () => ({ path: await backupDatabase() }));
