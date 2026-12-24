"use client";
import { useId, useState, type CSSProperties } from "react";
import { Facts } from "@/components/facts";
import { formatBytes, formatMs, formatRate, formatSeconds } from "@/lib/metrics";
import type { Turn } from "@/lib/use-chat";

type Props = {
  turn: Turn;
  /** How long it has taken so far, and the longest of the conversation. */
  total: number;
  longest: number;
  quantization: string | null;
};

/** The app's signature: how long you waited and how long it wrote, on one scale. */
export function ReplyMetrics({ turn, total, longest, quantization }: Props) {
  const [open, setOpen] = useState(false);
  const details = useId();
  const { metrics, memory } = turn;
  const wait = Math.min(turn.firstTextAt === null ? total : turn.firstTextAt - turn.sentAt, total);
  const size = (ms: number) => ({ "--share": ms / longest }) as CSSProperties;

  return (
    <div className="reply-metrics">
      <button type="button" className="trace" aria-expanded={open} aria-controls={details} onClick={() => setOpen(!open)} disabled={!metrics}>
        <span className="strip" aria-hidden="true">
          <i className="wait" style={size(wait)} />
          <i className="write" style={size(total - wait)} />
        </span>
        <span className="reading">
          {metrics ? (
            <>
              {metrics.tokensPerSecond !== null && <Figure value={`${formatRate(metrics.tokensPerSecond)} tokens/s`} />}
              {metrics.firstTextMs !== null && <Figure value={formatMs(metrics.firstTextMs)} after="to first text" />}
              <Figure value={formatSeconds(metrics.totalMs)} after="in total" />
            </>
          ) : (
            <span>{turn.state === "waiting" ? "Reading the message" : "Writing"}</span>
          )}
        </span>
        {metrics && <Chevron />}
      </button>
      <div id={details} hidden={!open}>
        <Facts
          rows={[
            ["Tokens generated", turn.state === "stopped" ? "Not counted, stopped" : (metrics?.tokens?.toString() ?? null)],
            ["Memory when it ended", memory ? formatBytes(memory.footprintBytes ?? memory.rssBytes) : null],
            ["Model", turn.model],
            ["Quantization", quantization],
          ]}
        />
      </div>
    </div>
  );
}

/** "220 ms" with the number standing out. */
function Figure({ value, after = "" }: { value: string; after?: string }) {
  const [amount, unit] = value.split(" ");
  return <span><b>{amount}</b> {unit} {after}</span>;
}

export function Chevron() {
  return (
    <svg className="chevron" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 4.5 6 8l3.5-3.5" />
    </svg>
  );
}
