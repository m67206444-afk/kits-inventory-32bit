import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type Ctx<P> = { req: NextRequest; params: P };

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get('host');
  } catch {
    return false;
  }
}

/**
 * The app has no user accounts, so write requests are protected against other web pages instead:
 * they must come from this app's own origin and carry a JSON body (which a plain cross-site form cannot send).
 */
export function isAllowedWrite(req: NextRequest): boolean {
  if (!sameOrigin(req)) return false;
  const type = req.headers.get('content-type') ?? '';
  return type.toLowerCase().startsWith('application/json');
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

export function route<P = Record<string, never>>(handler: (ctx: Ctx<P>) => Promise<unknown>) {
  return async (req: NextRequest, context: { params: Promise<P> }) => {
    try {
      if (req.method !== 'GET' && !isAllowedWrite(req)) throw new HttpError(403, 'בקשה לא מורשית');
      const data = await handler({ req, params: await context.params });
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
