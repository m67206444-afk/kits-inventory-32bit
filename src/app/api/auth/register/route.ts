import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { HttpError, readJson, toErrorResponse } from '@/lib/api';
import { registerSchema } from '@/lib/validation';
import { clientIp, createRateLimiter } from '@/lib/rateLimit';
import { Clearance } from '@/lib/rbac';

const limiter = createRateLimiter(5, 60 * 60 * 1000);

export async function POST(req: NextRequest) {
  try {
    const origin = req.headers.get('origin');
    if (origin && new URL(origin).host !== req.headers.get('host')) throw new HttpError(403, 'בקשה לא מורשית');

    const key = clientIp(req.headers);
    if (limiter.isLimited(key)) throw new HttpError(429, 'יותר מדי ניסיונות הרשמה. נסה שוב מאוחר יותר');

    const input = registerSchema.parse(await readJson(req));
    const taken = await prisma.user.findUnique({ where: { username: input.username } });
    if (taken) throw new HttpError(409, 'שם המשתמש כבר קיים');

    await prisma.user.create({
      data: {
        username: input.username,
        passwordHash: await bcrypt.hash(input.password, 12),
        fullName: input.fullName,
        clearance: Clearance.Basic,
      },
    });
    limiter.record(key);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
