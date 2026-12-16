import { getAdminUsername, readSession,SESSION_COOKIE } from '@/lib/auth';
import { withEstateStorage } from '@/lib/db-storage';
import { allowsEstatePage } from '@/lib/estate-access';
import { publicOrigin } from '@/lib/public-origin';
import { resolveActiveSession } from '@/lib/session-server';
import { readLimitedBody, RequestSizeError } from '@/lib/request-body';
import { NextResponse,type NextRequest } from 'next/server';

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  let originBase: string;
  try { originBase = publicOrigin(request.nextUrl.origin); }
  catch { return new NextResponse('The application origin is misconfigured.', { status: 503 }); }
  const session = readSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (
    pathname === '/api/auth/login' ||
    ((pathname === '/api/health' || pathname === '/health/live' || pathname === '/health/ready') && request.method === 'GET')
  ) {
    return NextResponse.next();
  }
  if (!pathname.startsWith('/api/') && session) {
    const systemAdmin = !session.account && session.role === 'ADMIN' && session.username === getAdminUsername();
    const active = systemAdmin ? session : await withEstateStorage(() => resolveActiveSession(request)).catch(() => null);
    if (pathname === '/login') {
      return active ? NextResponse.redirect(new URL(active.role === 'FIELD_STAFF' ? '/daily-log' : '/', originBase)) : NextResponse.next();
    }
    if (!active) return NextResponse.redirect(new URL('/login', originBase));
    if (!allowsEstatePage(active.role, pathname)) {
      return NextResponse.redirect(new URL(active.role === 'FIELD_STAFF' ? '/daily-log' : '/', originBase));
    }
  }
  if (pathname === '/login') return NextResponse.next();
  if (!session && pathname !== '/api/auth/logout') return pathname.startsWith('/api/')
    ? NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 })
    : NextResponse.redirect(new URL('/login', originBase));
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    const origin = request.headers.get('origin');
    if ((origin && origin !== originBase) || request.headers.get('sec-fetch-site') === 'cross-site') {
      return NextResponse.json({ error: 'Cross-site changes are not allowed.' }, { status: 403 });
    }
    if (request.body && ['POST', 'PUT', 'PATCH'].includes(request.method)) {
      try {
        const isBackupRoute = pathname.startsWith('/api/settings/backup/');
        const rawMax = Number.parseInt(process.env.ESTATE_MAX_BACKUP_BYTES || '', 10);
        const maxBytes = isBackupRoute
          ? (Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 50 * 1024 * 1024)
          : 1024 * 1024;
        const text = await readLimitedBody(request.clone(), maxBytes);
        if (text.length > 0) {
          if (!request.headers.get('content-type')?.includes('application/json')) return NextResponse.json({ error: 'Use an application/json request.' }, { status: 415 });
          const body = JSON.parse(text);
          if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Expected an object');
        }
      } catch (error) { return NextResponse.json({ error: error instanceof RequestSizeError ? 'Request is too large.' : 'A valid JSON object is required.' }, { status: error instanceof RequestSizeError ? 413 : 400 }); }
    }
  }
  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'private, no-store, max-age=0, must-revalidate');
  return response;
}
export const config = { matcher: ['/api/:path*', '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'] };
