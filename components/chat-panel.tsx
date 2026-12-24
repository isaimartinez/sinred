"use client";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Chevron, ReplyMetrics } from "@/components/reply-metrics";
import scores from "@/lib/scores.json";
import { toBlocks, toSpans } from "@/lib/text";
import type { ApiError, Health } from "@/lib/types";
import type { Turn } from "@/lib/use-chat";

type Props = {
  turns: Turn[];
  busy: boolean;
  health: Health | null;
  model: string;
  healthError: ApiError | null;
  onModel: (id: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  onRetry: () => void;
};

export function ChatPanel(props: Props) {
  const { turns, busy, health, model, healthError, onModel, onSend, onStop, onRetry } = props;
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const now = useNow(busy);
  const ready = health?.status === "ready";
  const models = health?.models ?? [];

  // Follows new text, unless the person has scrolled up to read.
  useEffect(() => {
    const element = log.current;
    if (element && follow.current) element.scrollTop = element.scrollHeight;
  }, [turns]);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const text = draft.trim();
    if (text === "" || busy || !ready) return;
    follow.current = true;
    setDraft("");
    onSend(text);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  // Every trace shares one scale: the longest takes the full width.
  const elapsed = (turn: Turn) => turn.metrics?.totalMs ?? Math.max(now - turn.sentAt, 0);
  const longest = Math.max(1, ...turns.map(elapsed));

  return (
    <main className="chat">
      <div
        className="log"
        ref={log}
        tabIndex={0}
        role="region"
        aria-label="Conversation"
        onScroll={({ currentTarget: at }) => {
          follow.current = at.scrollHeight - at.scrollTop - at.clientHeight < 48;
        }}
      >
        <HealthNotice health={health} error={healthError} onRetry={onRetry} />
        {turns.length === 0 && ready && (
          <div className="empty">
            <h2>Write the first message</h2>
            <p>The model is already running on this Mac.</p>
          </div>
        )}
        {turns.map((turn) => (
          <article key={turn.id} className="turn" aria-label={`Turn ${turn.id}`}>
            <p className="mine">{turn.question}</p>
            {turn.answer !== "" && <Answer text={turn.answer} />}
            {turn.error && <Problem error={turn.error} />}
            {turn.cutShort && <p className="small">The reply reached the token limit and was cut here.</p>}
            {turn.state === "stopped" && <p className="small">You stopped this reply.</p>}
            {(turn.metrics || turn.state === "waiting" || turn.state === "writing") && (
              <ReplyMetrics
                turn={turn}
                total={elapsed(turn)}
                longest={longest}
                quantization={models.find(({ id }) => id === turn.model)?.quantization ?? null}
              />
            )}
          </article>
        ))}
      </div>

      <form className="composer" onSubmit={submit}>
        <label htmlFor="message" className="visually-hidden">Message</label>
        <textarea
          id="message"
          rows={1}
          value={draft}
          placeholder={ready ? "Write a message" : "The model is not running yet"}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <label className="picker">
          <span className="visually-hidden">Model</span>
          <select value={model} disabled={busy || !ready} onChange={(event) => onModel(event.target.value)}>
            {(models.length > 0 ? models.map(({ id }) => id) : [model]).map((id) => (
              <option key={id} value={id}>{id.split("/").at(-1)}</option>
            ))}
          </select>
          <Chevron />
        </label>
        {busy ? (
          <button type="button" className="main" onClick={onStop}>Stop</button>
        ) : (
          <button type="submit" className="main" disabled={!ready || draft.trim() === ""}>Send</button>
        )}
      </form>
      <p className="small score">{scoreNote(model)}</p>
    </main>
  );
}

function scoreNote(model: string): string {
  const score = (scores as Record<string, { passed: number; total: number }>)[model];
  return score
    ? `This model passed ${score.passed} of ${score.total} short tasks, in English and Mexican Spanish. Check what matters.`
    : "This model's answers have not been scored in this repo.";
}

/** The clock of the trace being drawn. Stopped, it causes no renders. */
function useNow(running: boolean): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}

function Answer({ text }: { text: string }) {
  return (
    <div className="answer">
      {toBlocks(text).map((block, index) => {
        if (block.type === "code") return <pre key={index} tabIndex={0}><code>{block.text}</code></pre>;
        if (block.type === "heading") return <h3 key={index}>{block.text}</h3>;
        return (
          <p key={index}>
            {toSpans(block.text).map((span, at) => {
              if (span.type === "strong") return <strong key={at}>{span.text}</strong>;
              if (span.type === "em") return <em key={at}>{span.text}</em>;
              if (span.type === "code") return <code key={at}>{span.text}</code>;
              return span.text;
            })}
          </p>
        );
      })}
    </div>
  );
}

type NoticeProps = { health: Health | null; error: ApiError | null; onRetry: () => void };

function HealthNotice({ health, error, onRetry }: NoticeProps) {
  if (error) return <Problem error={error} onRetry={onRetry} />;
  if (health?.status === "model-missing") {
    return <Problem error={{ error: "The model is not on this Mac yet. Download it, then start the server.", fix: health.fix }} onRetry={onRetry} />;
  }
  if (health?.status === "server-down") {
    return <Problem error={{ error: "The model server is not running. Start it in another terminal, from the repo's folder.", fix: health.fix }} onRetry={onRetry} />;
  }
  return null;
}

function Problem({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  const [copied, setCopied] = useState(false);
  const { fix } = error;
  return (
    <div className="problem" role="alert">
      <p>{error.error}</p>
      {fix && (
        <div className="command">
          <code>{fix}</code>
          <button
            type="button"
            className="quiet"
            onClick={() => void navigator.clipboard.writeText(fix).then(() => setCopied(true))}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
      {onRetry && <button type="button" className="quiet" onClick={onRetry}>Check again</button>}
    </div>
  );
}
