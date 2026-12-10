import { estateRoute } from "@/lib/estate-route";
import { errorMessage as getErrorMessage } from "@/lib/errors";
import { createEmployee,getEmployees } from "@/lib/hr-data";
import { NextResponse } from "next/server";

export const GET = estateRoute(async function GET() {
  const list = getEmployees();
  return NextResponse.json(list);
});

export const POST = estateRoute(async function POST(req: Request) {
  try {
    const body = await req.json();
    const created = createEmployee(body);
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: getErrorMessage(err) }, { status: 400 });
  }
});
