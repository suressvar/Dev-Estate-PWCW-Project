import { estateRoute } from "@/lib/estate-route";
import { getSalesAnalytics } from "@/lib/sales-data";
import { NextResponse } from "next/server";

export const GET = estateRoute(async function GET() {
  const analytics = getSalesAnalytics();
  return NextResponse.json(analytics);
});
