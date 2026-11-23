import { route, readJson } from '@/lib/api';
import { intakeSchema } from '@/lib/validation';
import { intakeKit } from '@/lib/kits';

export const POST = route(async ({ req }) => {
  const input = intakeSchema.parse(await readJson(req));
  const kit = await intakeKit(input);
  return { id: kit.id };
});
