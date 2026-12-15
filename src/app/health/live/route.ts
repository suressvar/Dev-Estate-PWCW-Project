import { NextRequest } from "next/server";
import { GET as healthGet } from "@/app/api/health/route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const liveUrl = new URL(request.url);
  liveUrl.searchParams.set("mode", "live");
  return healthGet(new NextRequest(liveUrl, { headers: request.headers }));
}
