import { SESSION_COOKIE } from '@/lib/auth';
import { publicOrigin } from '@/lib/public-origin';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  let secure = false;
  try {
    secure = publicOrigin(request.nextUrl.origin).startsWith('https://');
  } catch {
    secure = request.nextUrl.protocol === 'https:';
  }
  const response = NextResponse.json({ success: true });
  response.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: '/',
    maxAge: 0,
  });
  return response;
}
