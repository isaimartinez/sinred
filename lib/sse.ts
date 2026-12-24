// Reads the stream of mlx_lm.server: "data: {...}" lines separated by empty lines.

export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "finish"; reason: string }
  | {
      type: "usage";
      completionTokens: number;
      promptTokens: number | null;
      /** The part of the prompt the server had already read for an earlier request. */
      cachedTokens: number | null;
      /** The versions of mlx-lm, mlx and macOS, as the server gives them. */
      runtime: string;
    };

type Chunk = {
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { completion_tokens?: number; prompt_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
  system_fingerprint?: string;
};

function eventsOf(chunk: Chunk): StreamEvent[] {
  const events: StreamEvent[] = [];
  const choice = chunk.choices?.[0];
  if (choice?.delta?.content) events.push({ type: "text", text: choice.delta.content });
  if (choice?.finish_reason) events.push({ type: "finish", reason: choice.finish_reason });
  if (typeof chunk.usage?.completion_tokens === "number") {
    events.push({
      type: "usage",
      completionTokens: chunk.usage.completion_tokens,
      promptTokens: chunk.usage.prompt_tokens ?? null,
      cachedTokens: chunk.usage.prompt_tokens_details?.cached_tokens ?? null,
      runtime: chunk.system_fingerprint ?? "",
    });
  }
  return events;
}

/**
 * A network chunk can cut a line in half, so the incomplete part is kept for the
 * next one. Comments (": keepalive 13/14") are ignored.
 */
export function createSseParser(): (piece: string) => StreamEvent[] {
  let pending = "";
  return (piece) => {
    pending += piece;
    const lines = pending.split("\n");
    pending = lines.pop() ?? "";
    return lines.flatMap((line) => {
      if (!line.startsWith("data:")) return [];
      const data = line.slice("data:".length).trim();
      if (data === "" || data === "[DONE]") return [];
      return eventsOf(JSON.parse(data) as Chunk);
    });
  };
}
