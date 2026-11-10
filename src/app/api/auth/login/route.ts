import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { startSession } from '@/lib/auth';
import { HttpError, readJson, toErrorResponse } from '@/lib/api';
import { loginSchema } from '@/lib/validation';
import { clientIp, createRateLimiter } from '@/lib/rateLimit';

const limiter = createRateLimiter(8, 10 * 60 * 1000);

// Compared against when the username does not exist, so timing does not reveal valid usernames.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

export async function POST(req: NextRequest) {
  try {
    const { username, password } = loginSchema.parse(await readJson(req));
    const key = `${clientIp(req.headers)}:${username.toLowerCase()}`;
    if (limiter.isLimited(key)) throw new HttpError(429, 'יותר מדי ניסיונות. נסה שוב בעוד מספר דקות');

    const user = await prisma.user.findUnique({ where: { username } });
    const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !user.active || !valid) {
      limiter.record(key);
      throw new HttpError(401, 'שם משתמש או סיסמה שגויים');
    }
    limiter.reset(key);
    await startSession(user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
