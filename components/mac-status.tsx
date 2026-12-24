"use client";
import { useSyncExternalStore } from "react";
import { Facts } from "@/components/facts";
import { formatBytes } from "@/lib/metrics";
import type { Health, SystemMetrics } from "@/lib/types";

type Props = { health: Health | null; system: SystemMetrics | null };

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** The top bar: the name, and what running on this Mac means and costs. */
export function MacStatus({ health, system }: Props) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const mac = system?.mac;
  const memory = system?.memory ?? null;
  const used = memory ? formatBytes(memory.footprintBytes ?? memory.rssBytes) : null;

  return (
    <header className="bar">
      <h1 className="wordmark">Sinred</h1>
      <button type="button" className="quiet" popoverTarget="this-mac">
        {used ? `On this Mac, ${used}` : "On this Mac"}
      </button>

      {/* A native popover: Escape and a tap outside close it. */}
      <section id="this-mac" className="this-mac" popover="auto" aria-label="On this Mac">
        <h2>The reply is generated on this Mac</h2>
        <ol className="route">
          <li><b>This browser</b></li>
          <li><b>The app</b><span>127.0.0.1:4317</span></li>
          <li><b>The model</b><span>127.0.0.1:8080</span></li>
        </ol>
        <p>All three parts are on this machine. No generation request goes out to the internet.</p>
        <p role="status" className="note">
          {online
            ? "This Mac is online right now. Turn off Wi-Fi and send another message: it should answer just the same."
            : "This Mac is offline right now. Send a message: it should answer just the same."}
        </p>
        <Facts
          rows={[
            ["Memory now", used],
            ["Memory, RSS", memory ? formatBytes(memory.rssBytes) : null],
            ["Process peak", memory?.footprintPeakBytes ? formatBytes(memory.footprintPeakBytes) : null],
            ["Chip", mac?.chip ?? null],
            ["Installed RAM", mac ? formatBytes(mac.memoryBytes) : null],
            ["mlx-lm", health?.runtimeVersion ?? null],
          ]}
        />
        <p className="small">
          Memory is that of the <code>mlx_lm.server</code> process: its <code>phys_footprint</code>, the number Activity
          Monitor shows. The peak is the highest since it started.
        </p>
        {mac?.hasFan === false && (
          <p className="small">This MacBook Air has no fan. The first reply does not describe a long conversation.</p>
        )}
      </section>
    </header>
  );
}
