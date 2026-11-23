import { route } from '@/lib/api';
import { loadCatalog } from '@/lib/catalog.server';

export const dynamic = 'force-dynamic';

export const GET = route(async () => ({ catalog: await loadCatalog() }));
