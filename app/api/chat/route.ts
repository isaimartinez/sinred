import { SERVE_COMMAND, isOwnRequest, listModels, mlxBaseUrl, streamChat } from "@/lib/mlx";
import type { ApiError, ChatMessage } from "@/lib/types";

export const dynamic = "force-dynamic";

function fail(status: number, error: string, fix: string | null = null) {
  return Response.json({ error, fix } satisfies ApiError, { status });
}

function isMessage(value: unknown): value is ChatMessage {
  if (typeof value !== "object" || value === null) return false;
  const { role, content } = value as Record<string, unknown>;
  return (role === "user" || role === "assistant") && typeof content === "string" && content !== "";
}

export async function POST(request: Request) {
  if (!isOwnRequest(request.headers)) return new Response(null, { status: 403 });

  const body = (await request.json().catch(() => null)) as { model?: unknown; messages?: unknown } | null;
  if (typeof body?.model !== "string" || !Array.isArray(body.messages)) {
    return fail(400, "The model or the messages are missing.");
  }
  const messages: unknown[] = body.messages;
  if (messages.length === 0 || !messages.every(isMessage)) {
    return fail(400, "The messages do not have the expected shape.");
  }

  try {
    mlxBaseUrl();
  } catch (error) {
    return fail(500, error instanceof Error ? error.message : "MLX_BASE_URL is not valid.");
  }

  try {
    const models = await listModels();
    if (!models) return fail(503, "The model server does not answer.", SERVE_COMMAND);
    // mlx_lm.server tries to load any id it is given. Only the ones on its list get through.
    if (!models.includes(body.model)) return fail(400, "That model is not on this Mac.");

    // When the person stops the reply, this signal stops the generation too.
    const upstream = await streamChat(body.model, messages, request.signal);
    if (!upstream.ok || !upstream.body) {
      return fail(502, `The model server answered ${upstream.status}.`);
    }
    return new Response(upstream.body, {
      headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform" },
    });
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return fail(502, error instanceof Error ? error.message : "The request to the model failed.", SERVE_COMMAND);
  }
}
