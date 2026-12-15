import { NextRequest } from "next/server";
import { GET as healthGet } from "@/app/api/health/route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const readyUrl = new URL(request.url);
  readyUrl.searchParams.delete("mode");
  return healthGet(new NextRequest(readyUrl, { headers: request.headers }));
}
