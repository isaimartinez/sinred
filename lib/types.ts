// The shapes that cross between the Next.js server and the browser. Types only.

export type Role = "user" | "assistant";

export type ChatMessage = { role: Role; content: string };

export type HealthStatus = "ready" | "server-down" | "model-missing";

export type Health = {
  status: HealthStatus;
  /** The default model, from MODEL_ID. */
  defaultModel: string;
  /** The ones mlx_lm.server says it can load. Empty if it does not answer. */
  models: { id: string; quantization: string | null }[];
  runtimeVersion: string | null;
  /** The exact command that fixes the status, if there is anything to fix. */
  fix: string | null;
};

export type ProcessMemory = {
  pid: number;
  /** What `ps` calls RSS. */
  rssBytes: number;
  /** macOS's phys_footprint, the number Activity Monitor shows. */
  footprintBytes: number | null;
  /** The highest phys_footprint since the process started, not for one reply. */
  footprintPeakBytes: number | null;
};

export type Mac = {
  chip: string;
  memoryBytes: number;
  macos: string;
  model: string | null;
  /** null if the Mac's model could not be read. */
  hasFan: boolean | null;
};

export type SystemMetrics = {
  mac: Mac;
  /** null if no mlx_lm.server is listening. */
  memory: ProcessMemory | null;
};

export type ApiError = { error: string; fix: string | null };
