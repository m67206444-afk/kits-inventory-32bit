import { guarded, readJson } from '@/lib/api';
import { Clearance } from '@/lib/rbac';
import { intakeSchema } from '@/lib/validation';
import { intakeKit } from '@/lib/kits';

export const POST = guarded(Clearance.Operate, async ({ user, req }) => {
  const input = intakeSchema.parse(await readJson(req));
  const kit = await intakeKit(user.id, input);
  return { id: kit.id };
});
