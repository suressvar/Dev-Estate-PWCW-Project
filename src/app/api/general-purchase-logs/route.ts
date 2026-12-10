import { estateRoute } from "@/lib/estate-route";
import { finiteNumber } from "@/lib/validation";
import { addGeneralPurchaseLog,deleteGeneralPurchaseLog,getGeneralPurchaseLogs } from "@/lib/transaction-logs";
import { NextResponse } from "next/server";

export const GET = estateRoute(async function GET() {
  return NextResponse.json(getGeneralPurchaseLogs());
});

export const POST = estateRoute(async function POST(request: Request) {
  try {
  const body = await request.json();
  for (const field of ['quantityKg', 'value', 'totalAmount', 'subtotal', 'taxPercent', 'taxAmount', 'discount', 'cost']) {
    if (body[field] !== undefined) finiteNumber(body[field], field);
  }
  const cost = Number(body.cost) || Number(body.totalAmount) || Number(body.subtotal) || 0;

  const newLog = addGeneralPurchaseLog({
    voucherNo: body.voucherNo,
    category: body.category || "General Estate Supplies",
    plotCropId: body.plotCropId || undefined,
    plotName: body.plotName || "General Estate",
    cropActivityName: body.cropActivityName || "N/A",
    vendorName: body.vendorName || "General Supplier",
    vendorBillNo: body.vendorBillNo || "",
    vendorContact: body.vendorContact || "",
    vendorGstin: body.vendorGstin || "",
    description: body.description || "General Purchase",
    items: body.items || [
      {
        id: `item_1`,
        description: body.description || "General Purchase Item",
        quantity: 1,
        unit: "units",
        rate: cost,
        amount: cost,
      },
    ],
    subtotal: Number(body.subtotal) || cost,
    taxPercent: Number(body.taxPercent) || 0,
    taxAmount: Number(body.taxAmount) || 0,
    discount: Number(body.discount) || 0,
    cost,
    paymentMode: body.paymentMode || "Bank Transfer",
    paymentStatus: body.paymentStatus || "PAID",
    date: body.date || new Date().toISOString().split("T")[0],
    loggedBy: body.loggedBy || "Estate Admin",
    notes: body.notes || "",
  });
  return NextResponse.json(newLog, { status: 201 });

  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid operational log." }, { status: 400 }); }
});

export const DELETE = estateRoute(async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing ID" }, { status: 400 });
  }
  deleteGeneralPurchaseLog(id);
  return NextResponse.json({ success: true });
});
