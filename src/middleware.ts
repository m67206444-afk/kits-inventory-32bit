import { NextRequest, NextResponse } from 'next/server';
import { isAllowedHost } from '@/lib/host';

// Every page and API route: refuse requests addressed to a foreign hostname (DNS rebinding). See lib/host.ts.
export function middleware(req: NextRequest) {
  if (isAllowedHost(req.headers.get('host'), process.env.ALLOWED_HOSTS)) return NextResponse.next();
  return new NextResponse('Misdirected request', { status: 421, headers: { 'Content-Type': 'text/plain' } });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
