"use client";
import { useState, useSyncExternalStore } from "react";
import type { Health } from "@/lib/types";

type Props = {
  health: Health | null;
  model: string;
  onModel: (id: string) => void;
  busy: boolean;
};

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

const shortName = (id: string) => id.split("/").at(-1) ?? id;

export function ModelStatus({ health, model, onModel, busy }: Props) {
  const [open, setOpen] = useState(false);
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const models = health?.models.length ? health.models : [{ id: model }];

  return (
    <header className="bar">
      <h1 className="wordmark">Sinred</h1>
      <label className="picker">
        <span className="visually-hidden">Model</span>
        <select value={model} disabled={busy || health?.status !== "ready"} onChange={(event) => onModel(event.target.value)}>
          {models.map(({ id }) => (
            <option key={id} value={id}>{shortName(id)}</option>
          ))}
        </select>
      </label>
      <button type="button" className="quiet" aria-expanded={open} aria-controls="offline" onClick={() => setOpen(!open)}>
        <PlugIcon />
        Offline
      </button>

      {open && (
        <section id="offline" className="offline" aria-label="Offline">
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
          <p className="small">This button explains the demo. It does not turn off Wi-Fi.</p>
        </section>
      )}
    </header>
  );
}

function PlugIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 2v4M12 2v4M4 6h10v2.5a5 5 0 0 1-10 0zM9 13.5V16" />
    </svg>
  );
}
