"use client";
import { useState } from "react";
import { formatBytes, formatMs, formatRate, formatSeconds } from "@/lib/metrics";
import type { Health, SystemMetrics } from "@/lib/types";
import type { Turn } from "@/lib/use-chat";

type Props = { turn: Turn | null; health: Health | null; system: SystemMetrics | null };

const EMPTY = "–";

export function MetricsPanel({ turn, health, system }: Props) {
  const [open, setOpen] = useState(false);
  const metrics = turn?.metrics ?? null;
  // Before the first reply, this shows the memory of the idle model.
  const memory = turn ? turn.memory : (system?.memory ?? null);
  const used = memory ? (memory.footprintBytes ?? memory.rssBytes) : null;
  const mac = system?.mac;
  const model = turn?.model ?? health?.defaultModel ?? null;
  const quantization = health?.models.find(({ id }) => id === model)?.quantization ?? null;

  return (
    <aside className="metrics" aria-label="Reply metrics">
      <h2>{turn ? `Reply ${turn.id}` : "No replies yet"}</h2>
      <dl className="figures">
        <div>
          <dt>Speed</dt>
          <dd>{metrics?.tokensPerSecond ? formatRate(metrics.tokensPerSecond) : EMPTY}<small>tokens/s</small></dd>
        </div>
        <div>
          <dt>First text</dt>
          <dd>{metrics?.firstTextMs != null ? formatMs(metrics.firstTextMs).replace(" ms", "") : EMPTY}<small>ms</small></dd>
        </div>
        <div>
          <dt>Memory</dt>
          <dd>{used === null ? EMPTY : <Unit value={formatBytes(used)} />}</dd>
        </div>
      </dl>

      <button type="button" className="quiet more" aria-expanded={open} aria-controls="details" onClick={() => setOpen(!open)}>
        {open ? "Hide details" : "Show details"}
      </button>

      <div id="details" className="facts" data-open={open}>
        <dl>
          <Fact name="Total time" value={metrics ? formatSeconds(metrics.totalMs) : null} />
          <Fact
            name="Tokens generated"
            value={turn?.state === "stopped" ? "Not counted, stopped" : (metrics?.tokens?.toString() ?? null)}
          />
          <Fact name="Memory, RSS" value={memory ? formatBytes(memory.rssBytes) : null} />
          <Fact
            name="Process peak"
            value={memory?.footprintPeakBytes ? formatBytes(memory.footprintPeakBytes) : null}
          />
          <Fact name="Model" value={model} />
          <Fact name="Quantization" value={quantization} />
          <Fact name="mlx-lm" value={health?.runtimeVersion ?? null} />
          <Fact name="Chip" value={mac?.chip ?? null} />
          <Fact name="Installed RAM" value={mac ? formatBytes(mac.memoryBytes) : null} />
        </dl>
        <div className="notes">
          <p>
            Memory is that of the <code>mlx_lm.server</code> process: its <code>phys_footprint</code>, the number Activity
            Monitor shows. The peak is the highest since it started, not for this reply.
          </p>
          {mac?.hasFan === false && (
            <p>This MacBook Air has no fan. The first reply does not describe a long conversation.</p>
          )}
        </div>
      </div>
    </aside>
  );
}

function Unit({ value }: { value: string }) {
  const [amount, unit] = value.split(" ");
  return <>{amount}<small>{unit}</small></>;
}

function Fact({ name, value }: { name: string; value: string | null }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{value ?? EMPTY}</dd>
    </div>
  );
}
