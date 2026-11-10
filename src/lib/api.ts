import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { getCurrentUser, type SessionUser } from './auth';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type Ctx<P> = { user: SessionUser; req: NextRequest; params: P };

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get('host');
  } catch {
    return false;
  }
}

export function toErrorResponse(error: unknown): NextResponse {
  if (error instanceof HttpError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    const message = error.issues[0]?.message ?? 'קלט לא תקין';
    return NextResponse.json({ error: message }, { status: 400 });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return NextResponse.json({ error: 'הרשומה או העמדה כבר תפוסה' }, { status: 409 });
    }
    if (error.code === 'P2025') {
      return NextResponse.json({ error: 'הרשומה לא נמצאה' }, { status: 404 });
    }
  }
  console.error(error);
  return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 });
}

export function guarded<P = Record<string, never>>(
  minClearance: number,
  handler: (ctx: Ctx<P>) => Promise<unknown>,
) {
  return async (req: NextRequest, context: { params: Promise<P> }) => {
    try {
      if (req.method !== 'GET' && !sameOrigin(req)) throw new HttpError(403, 'בקשה לא מורשית');
      const user = await getCurrentUser();
      if (!user) throw new HttpError(401, 'נדרשת התחברות');
      if (user.clearance < minClearance) throw new HttpError(403, 'אין הרשאה לפעולה זו');
      const data = await handler({ user, req, params: await context.params });
      return NextResponse.json(data ?? { ok: true });
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}

export async function readJson(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, 'גוף הבקשה אינו JSON תקין');
  }
}
