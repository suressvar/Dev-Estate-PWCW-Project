import { estateRoute } from "@/lib/estate-route";
import { getAllInventoryAlerts } from "@/lib/inventory-data";
import { NextResponse } from "next/server";

export const GET = estateRoute(async function GET() {
  const alerts = getAllInventoryAlerts();
  return NextResponse.json(alerts);
});
