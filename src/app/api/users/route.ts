import { estateRoute } from "@/lib/estate-route";
import { errorMessage as getErrorMessage } from "@/lib/errors";
import { resolveActiveSession } from "@/lib/session-server";
import {
  ConflictError,
  createUserAccount,
  deleteUserAccount,
  listUserAccounts,
  updateUserAccountStatus,
} from "@/lib/users-data";
import { ValidationError } from "@/lib/validation";
import { NextRequest, NextResponse } from "next/server";

function adminForbiddenResponse() {
  return NextResponse.json(
    { error: "Only an admin account can add or manage user accounts." },
    { status: 403 }
  );
}

export const GET = estateRoute(async function GET(request: NextRequest) {
  const session = resolveActiveSession(request);
  if (!session) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }

  const canManageAccounts = session.role === "ADMIN";
  return NextResponse.json(
    {
      currentUser: session,
      canManageAccounts,
      accounts: canManageAccounts ? listUserAccounts() : [],
    },
    { headers: { "Cache-Control": "no-store" } }
  );
});

export const POST = estateRoute(async function POST(request: NextRequest) {
  const session = resolveActiveSession(request);
  if (!session) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  if (session.role !== "ADMIN") {
    return adminForbiddenResponse();
  }

  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }
    const account = createUserAccount(body, session.username);
    return NextResponse.json({ account }, { status: 201 });
  } catch (error) {
    if (error instanceof ConflictError) {
      return NextResponse.json({ error: getErrorMessage(error) }, { status: 409 });
    }
    if (error instanceof ValidationError || error instanceof SyntaxError) {
      return NextResponse.json({ error: getErrorMessage(error) }, { status: 400 });
    }
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
});

export const PATCH = estateRoute(async function PATCH(request: NextRequest) {
  const session = resolveActiveSession(request);
  if (!session) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  if (session.role !== "ADMIN") {
    return adminForbiddenResponse();
  }

  try {
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : "";
    if (!id || typeof body?.active !== "boolean") {
      return NextResponse.json({ error: "Account ID and active status are required." }, { status: 400 });
    }
    const account = updateUserAccountStatus(id, body.active, session.username);
    return NextResponse.json({ account });
  } catch (error) {
    if (error instanceof ValidationError || error instanceof SyntaxError) {
      return NextResponse.json({ error: getErrorMessage(error) }, { status: 400 });
    }
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
});

export const DELETE = estateRoute(async function DELETE(request: NextRequest) {
  const session = resolveActiveSession(request);
  if (!session) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  if (session.role !== "ADMIN") {
    return adminForbiddenResponse();
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id") || "";
    if (!id) {
      return NextResponse.json({ error: "Account ID is required." }, { status: 400 });
    }
    const deleted = deleteUserAccount(id, session.username);
    if (!deleted) {
      return NextResponse.json({ error: "User account not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: getErrorMessage(error) }, { status: 400 });
    }
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 });
  }
});
