import { estateRoute } from "@/lib/estate-route";
import { authenticateCredentials, createSession, SESSION_COOKIE, SESSION_SECONDS } from '@/lib/auth';
import { readLimitedBody, RequestSizeError } from '@/lib/request-body';
import { findActiveUserAccount } from '@/lib/users-data';
import { publicOrigin } from '@/lib/public-origin';
import { isSecureRequest, resolveClientIp } from '@/lib/proxy-ip';
import { NextRequest, NextResponse } from 'next/server';

const attempts = new Map<string, { count: number; until: number }>();

export const POST = estateRoute(async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  const originBase = publicOrigin(request.nextUrl.origin);
  if ((origin && origin !== originBase) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return NextResponse.json({ error: 'Cross-site sign-in is not allowed.' }, { status: 403 });
  }

  const now = Date.now();
  for (const [entryKey, value] of attempts) {
    if (value.until <= now) attempts.delete(entryKey);
  }

  try {
    const raw = await readLimitedBody(request, 8192);
    const body = JSON.parse(raw);
    if (
      !body ||
      typeof body !== 'object' ||
      typeof body.username !== 'string' ||
      body.username.length > 128 ||
      typeof body.password !== 'string' ||
      !body.username.trim() ||
      !body.password
    ) {
      return NextResponse.json({ error: 'Please enter both username and password.' }, { status: 400 });
    }

    const clientIp = resolveClientIp(request);
    const key = body.username.trim().toLowerCase();
    const ipKey = clientIp ? `ip:${clientIp}` : null;
    const previous = attempts.get(key);
    const previousIp = ipKey ? attempts.get(ipKey) : undefined;
    if ((previous && previous.count >= 10) || (previousIp && previousIp.count >= 30)) {
      return NextResponse.json({ error: 'Too many sign-in attempts. Try again in 15 minutes.' }, { status: 429 });
    }

    const authenticated = authenticateCredentials(body.username, body.password, (username) => {
      try {
        return findActiveUserAccount(username);
      } catch {
        return undefined;
      }
    });

    if (!authenticated) {
      if (attempts.size > 500 && !previous) attempts.clear();
      attempts.set(key, { count: (previous?.count || 0) + 1, until: previous?.until || now + 15 * 60 * 1000 });
      if (ipKey) {
        attempts.set(ipKey, { count: (previousIp?.count || 0) + 1, until: previousIp?.until || now + 15 * 60 * 1000 });
      }
      return NextResponse.json({ error: 'Invalid username or password.' }, { status: 401 });
    }

    attempts.delete(key);
    if (ipKey) attempts.delete(ipKey);
    const response = NextResponse.json({
      success: true,
      username: authenticated.username,
      role: authenticated.role,
    });
    response.cookies.set(
      SESSION_COOKIE,
      createSession(authenticated.username, Date.now(), authenticated.role, authenticated.account),
      {
        httpOnly: true,
        secure: isSecureRequest(request, originBase),
        sameSite: 'strict',
        path: '/',
        maxAge: SESSION_SECONDS,
      }
    );
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch (error) {
    if (error instanceof RequestSizeError) {
      return NextResponse.json({ error: 'Sign-in request is too large.' }, { status: 413 });
    }
    return NextResponse.json(
      {
        error:
          error instanceof SyntaxError
            ? 'Invalid JSON request.'
            : 'Sign-in is unavailable. Check the server authentication configuration.',
      },
      { status: error instanceof SyntaxError ? 400 : 503 }
    );
  }
}, true);
