"use client";
// The state of the conversation and the stopwatch of each reply. It draws nothing.
import { useCallback, useEffect, useRef, useState } from "react";
import { replyMetrics, type ReplyMetrics } from "./metrics.ts";
import { createSseParser } from "./sse.ts";
import type { ApiError, ChatMessage, ProcessMemory, SystemMetrics } from "./types.ts";

export type Turn = {
  id: number;
  question: string;
  answer: string;
  model: string;
  state: "waiting" | "writing" | "done" | "stopped" | "failed";
  sentAt: number;
  firstTextAt: number | null;
  /** Both are filled in at the end. */
  metrics: ReplyMetrics | null;
  memory: ProcessMemory | null;
  /** The model reached max_tokens. */
  cutShort: boolean;
  error: ApiError | null;
};

const LOST: ApiError = { error: "The connection to the app was lost.", fix: null };

function historyOf(turns: Turn[]): ChatMessage[] {
  // A turn with no answer would leave two questions in a row, so it is not sent.
  return turns
    .filter((turn) => turn.answer !== "")
    .flatMap((turn) => [
      { role: "user", content: turn.question },
      { role: "assistant", content: turn.answer },
    ]);
}

async function readMemory(): Promise<ProcessMemory | null> {
  try {
    const response = await fetch("/api/metrics", { cache: "no-store" });
    return response.ok ? ((await response.json()) as SystemMetrics).memory : null;
  } catch {
    return null;
  }
}

export function useChat(onFailure: () => void) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const abort = useRef<AbortController | null>(null);
  const nextId = useRef(1);

  useEffect(() => () => abort.current?.abort(), []);

  const last = turns.at(-1);
  const busy = last?.state === "waiting" || last?.state === "writing";

  const send = useCallback(
    async (question: string, model: string) => {
      if (abort.current) return;
      const controller = new AbortController();
      abort.current = controller;
      const id = nextId.current++;
      const patch = (change: Partial<Turn>) =>
        setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, ...change } : turn)));

      const messages: ChatMessage[] = [...historyOf(turns), { role: "user", content: question }];
      const sentAt = performance.now();
      let firstTextAt: number | null = null;
      let endedAt: number | null = null;
      let completionTokens: number | null = null;
      let answer = "";

      setTurns((all) => [
        ...all,
        {
          id, question, model, sentAt,
          answer: "", state: "waiting", firstTextAt: null,
          metrics: null, memory: null, cutShort: false, error: null,
        },
      ]);

      const measure = () =>
        replyMetrics({ sentAt, firstTextAt, endedAt: endedAt ?? performance.now(), completionTokens });

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ model, messages }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          const error = (await response.json().catch(() => LOST)) as ApiError;
          patch({ state: "failed", error });
          onFailure();
          return;
        }

        const parse = createSseParser();
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          for (const event of parse(value)) {
            if (event.type === "text") {
              firstTextAt ??= performance.now();
              answer += event.text;
            } else if (event.type === "finish") {
              endedAt = performance.now();
              if (event.reason === "length") patch({ cutShort: true });
            } else {
              completionTokens = event.completionTokens;
            }
          }
          if (answer !== "") patch({ state: "writing", answer, firstTextAt });
        }

        // The stream closed without saying it was done: the server went down halfway.
        if (endedAt === null) {
          patch({ state: "failed", error: { ...LOST, error: "The model server cut the reply off." }, metrics: measure() });
          onFailure();
          return;
        }
        const metrics = measure();
        patch({ metrics, memory: await readMemory(), state: "done" });
      } catch {
        if (controller.signal.aborted) {
          patch({ state: "stopped", metrics: measure(), memory: await readMemory() });
        } else {
          patch({ state: "failed", error: LOST, metrics: measure() });
          onFailure();
        }
      } finally {
        abort.current = null;
      }
    },
    [turns, onFailure],
  );

  const stop = useCallback(() => abort.current?.abort(), []);

  return { turns, busy, send, stop };
}
