import { NextRequest, NextResponse } from "next/server";
import { queryEstate } from "@/lib/storage/pool";

export const dynamic = "force-dynamic";

const READINESS_QUERY = `
  SELECT json_build_object(
    'hasStateTable', to_regclass('public.estate_state') IS NOT NULL,
    'hasHistoryTable', to_regclass('public.estate_reset_history') IS NOT NULL,
    'initialized', COALESCE((
      SELECT count(*) = 1
      FROM public.estate_state
      WHERE singleton AND revision >= 0 AND jsonb_typeof(payload) = 'object'
    ), false)
  )::text AS value;
`;

type ReadinessStatus = {
  hasStateTable: boolean;
  hasHistoryTable: boolean;
  initialized: boolean;
};

function noStoreJson(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

export async function GET(request: NextRequest) {
  const timestamp = new Date().toISOString();
  const mode = request.nextUrl.searchParams.get("mode");
  if (mode === "live") {
    return noStoreJson({ status: "ok", mode: "live", timestamp }, 200);
  }

  try {
    const raw = await queryEstate(READINESS_QUERY);
    if (!raw) {
      return noStoreJson(
        { status: "unavailable", database: "error", initialized: false, reason: "storage_error", timestamp },
        503
      );
    }
    const check = JSON.parse(raw) as ReadinessStatus;
    if (!check.hasStateTable || !check.hasHistoryTable) {
      return noStoreJson(
        { status: "unavailable", database: "ok", initialized: false, reason: "schema_missing", timestamp },
        503
      );
    }
    if (!check.initialized) {
      return noStoreJson(
        { status: "unavailable", database: "ok", initialized: false, reason: "uninitialized", timestamp },
        503
      );
    }
    return noStoreJson(
      { status: "ready", database: "ok", initialized: true, timestamp },
      200
    );
  } catch {
    return noStoreJson(
      { status: "unavailable", database: "error", initialized: false, reason: "database_unreachable", timestamp },
      503
    );
  }
}
