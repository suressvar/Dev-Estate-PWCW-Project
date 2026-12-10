import { getAdminUsername, readSession, SESSION_COOKIE, type UserRole } from "./auth";
import { findActiveUserAccount } from "./users-data";
import type { NextRequest } from "next/server";

export interface ActiveSession {
  username: string;
  role: UserRole;
  isSystemAdmin: boolean;
}

/**
 * Resolve the signed session cookie and verify non-system accounts are still active
 * in storage so deleted or disabled accounts immediately lose access.
 */
export function resolveActiveSession(request: NextRequest): ActiveSession | null {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = readSession(token);
  if (!session) return null;

  if (!session.account && session.username === getAdminUsername() && session.role === "ADMIN") {
    return { username: session.username, role: "ADMIN", isSystemAdmin: true };
  }

  try {
    const account = findActiveUserAccount(session.username);
    if (!account || session.account?.accountId !== account.id || session.account.sessionVersion !== (account.sessionVersion ?? 0)) return null;
    return { username: account.username, role: account.role, isSystemAdmin: false };
  } catch {
    return null;
  }
}
