import { estateRoute } from "@/lib/estate-route";
import { NextResponse } from "next/server";

export const POST = estateRoute(async function POST() {
  return NextResponse.json({ found: false });
});
