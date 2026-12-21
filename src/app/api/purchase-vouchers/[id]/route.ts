import { estateRoute } from "@/lib/estate-route";
import { getExpenseLedgerById } from "@/lib/accounting-data";
import { errorMessage as getErrorMessage } from "@/lib/errors";
import {
  deleteGeneralPurchaseLog,
  getGeneralPurchaseLogById,
  updateGeneralPurchaseLog,
} from "@/lib/transaction-logs";
import { dateKey, finiteNumber, positiveNumber, requiredText } from "@/lib/validation";
import { NextResponse } from "next/server";

export const GET = estateRoute(async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const item = getGeneralPurchaseLogById(id);
  if (!item) return NextResponse.json({ error: "Purchase voucher not found" }, { status: 404 });
  return NextResponse.json(item);
});

export const PUT = estateRoute(async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const body = await request.json();
    if (body.vendorName !== undefined) requiredText(body.vendorName, "Supplier name");
    if (body.date !== undefined) dateKey(body.date);
    if (Array.isArray(body.items) && body.items.length > 0) {
      for (const item of body.items) {
        requiredText(item.description, "Item description");
        positiveNumber(item.quantity, "Quantity");
        finiteNumber(item.rate, "Rate");
      }
    }
    const ledger = body.ledgerId ? getExpenseLedgerById(body.ledgerId) : undefined;
    const particularName = ledger ? ledger.ledgerName : body.particularName;

    const updated = updateGeneralPurchaseLog(id, {
      ...body,
      ...(body.ledgerId !== undefined ? { ledgerId: body.ledgerId || undefined, particularName: particularName || undefined } : {}),
    });
    if (!updated) return NextResponse.json({ error: "Purchase voucher not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error) {
    return NextResponse.json({ error: getErrorMessage(error) || "Unable to update voucher." }, { status: 400 });
  }
});

export const DELETE = estateRoute(async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const existing = getGeneralPurchaseLogById(id);
    if (!existing) return NextResponse.json({ error: "Purchase voucher not found" }, { status: 404 });
    deleteGeneralPurchaseLog(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: getErrorMessage(error) || "Unable to delete voucher." }, { status: 400 });
  }
});
