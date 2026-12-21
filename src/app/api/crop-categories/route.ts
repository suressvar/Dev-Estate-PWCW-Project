import { estateRoute } from "@/lib/estate-route";
import {
createCropCategory,
deleteCropCategory,
getCropCategories,
updateCropCategory,
} from "@/lib/master-data";
import { NextResponse } from "next/server";

export const GET = estateRoute(async function GET() {
  try {
    const categories = getCropCategories();
    return NextResponse.json(categories);
  } catch  {
    return NextResponse.json(
      { error: "Failed to fetch crop categories" },
      { status: 500 }
    );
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
    const newCategory = createCropCategory(body.category);
    return NextResponse.json({ category: newCategory }, { status: 201 });
  } catch  {
    return NextResponse.json(
      { error: "Failed to create crop category" },
      { status: 500 }
    );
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
    const categories = updateCropCategory(body.oldCategory, body.newCategory);
    return NextResponse.json({ success: true, categories });
  } catch {
    return NextResponse.json(
      { error: "Failed to update crop category" },
      { status: 500 }
    );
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
    deleteCropCategory(category);
    return NextResponse.json({ success: true });
  } catch  {
    return NextResponse.json(
      { error: "Failed to delete crop category" },
      { status: 500 }
    );
  }
});
