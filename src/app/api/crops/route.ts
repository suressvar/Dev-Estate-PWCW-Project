import { estateRoute } from "@/lib/estate-route";
import { createCrop,deleteCrop,getCrops,updateCrop } from "@/lib/master-data";
import { NextResponse } from "next/server";

export const GET = estateRoute(async function GET() {
  return NextResponse.json(getCrops());
});

export const POST = estateRoute(async function POST(request: Request) {
  const body = await request.json();
  const newCrop = createCrop({
    name: body.name,
    type: body.type || "CROP",
  });
  return NextResponse.json(newCrop, { status: 201 });
});

export const PUT = estateRoute(async function PUT(request: Request) {
  const body = await request.json();
  const updated = updateCrop(body.id, {
    name: body.name,
    type: body.type,
  });
  return NextResponse.json(updated);
});

export const DELETE = estateRoute(async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (id) {
    deleteCrop(id);
    return NextResponse.json({ success: true });
  }
  return NextResponse.json({ error: "Missing ID" }, { status: 400 });
});
