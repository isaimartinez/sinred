import { readMac, readProcessMemory } from "@/lib/mac";
import { isOwnRequest } from "@/lib/mlx";
import type { ApiError, SystemMetrics } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isOwnRequest(request.headers)) return new Response(null, { status: 403 });
  try {
    const [mac, memory] = await Promise.all([readMac(), readProcessMemory()]);
    return Response.json({ mac, memory } satisfies SystemMetrics);
  } catch {
    const body: ApiError = { error: "This Mac's details could not be read.", fix: null };
    return Response.json(body, { status: 500 });
  }
}
