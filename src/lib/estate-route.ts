import { NextRequest, NextResponse } from "next/server";
import { readSession, SESSION_COOKIE } from "./auth";
import { EstateConflictError, withEstateStorage } from "./db-storage";
import { allowsEstateApi } from "./estate-access";
import { resolveActiveSession } from "./session-server";

let writeQueue: Promise<void> = Promise.resolve();

function serializeWrite<T>(work: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(work, work);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}

export function estateRoute<Args extends unknown[]>(handler: (...args: Args) => Promise<Response>, publicRoute = false) {
  return async (...args: Args) => {
    const input = args[0] as NextRequest | Request;
    const request = input instanceof NextRequest || ("nextUrl" in input && "cookies" in input)
      ? (input as NextRequest)
      : new NextRequest(input);
    if (!publicRoute && !readSession(request.cookies.get(SESSION_COOKIE)?.value)) {
      return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
    }
    const execute = () => withEstateStorage(async () => {
      if (!publicRoute) {
        const session = resolveActiveSession(request);
        if (!session) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
        if (!allowsEstateApi(session.role, request.nextUrl.pathname, request.method)) {
          return NextResponse.json({ error: "You do not have permission to access this resource." }, { status: 403 });
        }
      }
      return handler(...args);
    });
    try {
      const isRead = ['GET', 'HEAD', 'OPTIONS'].includes(request.method);
      return await (isRead ? execute() : serializeWrite(execute));
    } catch (error) {
      if (error instanceof EstateConflictError) return NextResponse.json({ error: error.message }, { status: 409 });
      console.error("Estate request failed", error instanceof Error ? error.message : error);
      return NextResponse.json({ error: "Estate records are temporarily unavailable. Try again shortly." }, { status: 503 });
    }
  };
}
