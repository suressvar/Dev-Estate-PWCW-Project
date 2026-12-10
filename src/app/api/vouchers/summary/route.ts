import { estateRoute } from "@/lib/estate-route";
import { getVouchersSummary } from "@/lib/vouchers-data";
import { NextResponse } from "next/server";

export const GET = estateRoute(async function GET() {
  const summary = getVouchersSummary();
  return NextResponse.json(summary);
});
