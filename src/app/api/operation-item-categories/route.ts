import { estateRoute } from "@/lib/estate-route";
import { errorMessage as getErrorMessage } from "@/lib/errors";
import {
  createOperationItemCategory,
  deleteOperationItemCategory,
  getOperationItemCategories,
  updateOperationItemCategory,
} from "@/lib/operation-items-data";
import { NextResponse } from "next/server";

export const GET = estateRoute(async function GET() {
  try {
    const categories = getOperationItemCategories();
    return NextResponse.json({ categories });
  } catch (error) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
});

export const POST = estateRoute(async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!body.category || typeof body.category !== "string" || !body.category.trim()) {
      return NextResponse.json(
        { error: "Category name is required" },
        { status: 400 }
      );
    }
    const categories = createOperationItemCategory(body.category);
    return NextResponse.json(
      { success: true, category: body.category.trim(), categories },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
});

export const PUT = estateRoute(async function PUT(request: Request) {
  try {
    const body = await request.json();
    if (!body.oldCategory || typeof body.oldCategory !== "string" || !body.newCategory || typeof body.newCategory !== "string" || !body.newCategory.trim()) {
      return NextResponse.json(
        { error: "Both oldCategory and newCategory are required" },
        { status: 400 }
      );
    }
    const categories = updateOperationItemCategory(body.oldCategory, body.newCategory);
    return NextResponse.json({ success: true, categories });
  } catch (error) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
});

export const DELETE = estateRoute(async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    if (!category) {
      return NextResponse.json(
        { error: "Category parameter is required" },
        { status: 400 }
      );
    }
    const categories = deleteOperationItemCategory(category);
    return NextResponse.json({ success: true, categories });
  } catch (error) {
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
});
