import { estateRoute } from "@/lib/estate-route";
import { errorMessage as getErrorMessage } from "@/lib/errors";
import { deleteLeave,updateLeave } from "@/lib/hr-data";
import { NextResponse } from "next/server";

export const PUT = estateRoute(async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const body = await req.json();
    const updated = updateLeave(id, body);
    if (!updated) return NextResponse.json({ error: "Leave not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json({ error: getErrorMessage(err) }, { status: 400 });
  }
});

export const DELETE = estateRoute(async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const ok = deleteLeave(id);
    return ok ? NextResponse.json({ success: true }) : NextResponse.json({ error: 'Leave not found.' }, { status: 404 });
  } catch (error) { return NextResponse.json({ error: getErrorMessage(error) }, { status: 409 }); }
});
