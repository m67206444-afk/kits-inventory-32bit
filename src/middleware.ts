import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifyToken } from '@/lib/token';

const PUBLIC_API = ['/api/auth/login', '/api/auth/register'];

// Pages guard themselves with getCurrentUser() + redirect('/login'), which emits a relative redirect.
// Redirecting here would need an absolute URL, and Next resolves its host as "localhost" behind the desktop wrapper.
export async function middleware(req: NextRequest) {
  if (PUBLIC_API.includes(req.nextUrl.pathname)) return NextResponse.next();
  const userId = await verifyToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (userId) return NextResponse.next();
  return NextResponse.json({ error: 'נדרשת התחברות' }, { status: 401 });
}

export const config = {
  matcher: ['/api/:path*'],
};
