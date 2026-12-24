import { isOwnRequest, readHealth } from "@/lib/mlx";
import type { ApiError, Health } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isOwnRequest(request.headers)) return new Response(null, { status: 403 });
  try {
    return Response.json((await readHealth()) satisfies Health);
  } catch (error) {
    // The only thing that throws here is an MLX_BASE_URL that is not this machine.
    const message = error instanceof Error ? error.message : "The status could not be read.";
    return Response.json({ error: message, fix: null } satisfies ApiError, { status: 500 });
  }
}
