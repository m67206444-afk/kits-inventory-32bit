import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** Used by the desktop wrapper to know the internal server is up. */
export function GET() {
  return NextResponse.json({ ok: true });
}
