import { isIP } from "node:net";
import type { NextRequest } from "next/server";

export function getTrustedProxyHops(): number {
  const raw = process.env.TRUSTED_PROXY_HOPS;
  if (raw === undefined || raw === "") return 1;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(parsed, 10);
}

/**
 * Resolve the client IP from X-Forwarded-For counting trusted proxy hops from the right.
 * Returns null when proxy trust is disabled (TRUSTED_PROXY_HOPS=0) or insufficient hops exist.
 */
export function resolveClientIp(request: NextRequest): string | null {
  const hops = getTrustedProxyHops();
  if (hops <= 0) return null;
  const header = request.headers.get("x-forwarded-for");
  if (!header) return null;
  const candidates = header
    .split(",")
    .map((part) => part.trim())
    .filter((part) => isIP(part) !== 0);
  if (candidates.length < hops) return null;
  return candidates[candidates.length - hops];
}

export function isSecureRequest(request: NextRequest, originBase: string): boolean {
  if (originBase.startsWith("https://")) return true;
  if (getTrustedProxyHops() <= 0) return false;
  const proto = request.headers.get("x-forwarded-proto");
  if (!proto) return false;
  const values = proto.split(",").map((p) => p.trim().toLowerCase()).filter(Boolean);
  return values[values.length - 1] === "https";
}
