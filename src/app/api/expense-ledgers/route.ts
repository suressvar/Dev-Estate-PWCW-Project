import { estateRoute } from "@/lib/estate-route";
import { createExpenseLedger,getExpenseLedgers } from "@/lib/accounting-data";
import { errorMessage as getErrorMessage } from "@/lib/errors";
import { NextResponse } from "next/server";

export const GET = estateRoute(async function GET() {
  const ledgers = getExpenseLedgers();
  return NextResponse.json(ledgers);
});

export const POST = estateRoute(async function POST(req: Request) {
  try {
    const body = await req.json();
    const newLedger = createExpenseLedger(body);
    return NextResponse.json(newLedger, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: getErrorMessage(err) }, { status: 400 });
  }
});
