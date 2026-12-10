import { estateRoute } from "@/lib/estate-route";
import { errorMessage as getErrorMessage } from "@/lib/errors";
import { deleteEmployee,getEmployeeById,updateEmployee } from "@/lib/hr-data";
import { NextResponse } from "next/server";

export const GET = estateRoute(async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const emp = getEmployeeById(id);
  if (!emp) return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  return NextResponse.json(emp);
});

export const PUT = estateRoute(async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const body = await req.json();
    const updated = updateEmployee(id, body);
    if (!updated) return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json({ error: getErrorMessage(err) }, { status: 400 });
  }
});

export const DELETE = estateRoute(async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ok = deleteEmployee(id);
  if (!ok) {
    return NextResponse.json(
      { error: "Cannot delete employee with existing attendance or salary records" },
      { status: 400 }
    );
  }
  return NextResponse.json({ success: true });
});
