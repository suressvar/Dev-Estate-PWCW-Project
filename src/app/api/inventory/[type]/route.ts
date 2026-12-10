import { estateRoute } from "@/lib/estate-route";
import { getInventory,InventoryType } from "@/lib/inventory-data";
import { NextResponse } from "next/server";

export const GET = estateRoute(async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  const list = getInventory(type as InventoryType);
  return NextResponse.json(list);
});
