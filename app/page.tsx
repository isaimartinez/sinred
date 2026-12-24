"use client";
import { useCallback, useEffect, useState } from "react";
import { ChatPanel } from "@/components/chat-panel";
import { MetricsPanel } from "@/components/metrics-panel";
import { ModelStatus } from "@/components/model-status";
import type { ApiError, Health, SystemMetrics } from "@/lib/types";
import { useChat } from "@/lib/use-chat";

const RECHECK_MS = 3000;

export default function Page() {
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState<ApiError | null>(null);
  const [system, setSystem] = useState<SystemMetrics | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  const check = useCallback(async () => {
    try {
      const [healthResponse, metricsResponse] = await Promise.all([
        fetch("/api/health", { cache: "no-store" }),
        fetch("/api/metrics", { cache: "no-store" }),
      ]);
      if (healthResponse.ok) {
        setHealth((await healthResponse.json()) as Health);
        setHealthError(null);
      } else {
        setHealthError((await healthResponse.json()) as ApiError);
      }
      if (metricsResponse.ok) setSystem((await metricsResponse.json()) as SystemMetrics);
    } catch {
      setHealthError({ error: "The Next.js app does not answer. Start it again.", fix: "npm run dev" });
    }
  }, []);

  // Asks on open and, while something is missing, every few seconds: whoever just
  // started the server sees the screen get ready without a reload.
  const ready = health?.status === "ready" && healthError === null;
  useEffect(() => {
    if (ready) return;
    void check();
    const timer = setInterval(() => void check(), RECHECK_MS);
    return () => clearInterval(timer);
  }, [ready, check]);

  const { turns, busy, send, stop } = useChat(check);
  const model = picked ?? health?.defaultModel ?? "";
  const shown = turns.find((turn) => turn.id === selected) ?? turns.at(-1) ?? null;

  return (
    <div className="app">
      <ModelStatus health={health} model={model} onModel={setPicked} busy={busy} />
      <MetricsPanel turn={shown} health={health} system={system} />
      <ChatPanel
        turns={turns}
        busy={busy}
        health={health}
        model={model}
        healthError={healthError}
        selected={shown?.id ?? null}
        onSelect={setSelected}
        onSend={(text) => {
          setSelected(null);
          void send(text, model);
        }}
        onStop={stop}
        onRetry={() => void check()}
      />
    </div>
  );
}
