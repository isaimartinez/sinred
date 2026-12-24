// The only door to mlx_lm.server. It runs on the Next.js server only.
import { readFile, readdir, access } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import type { ChatMessage, Health } from "./types.ts";

export const DEFAULT_MODEL = process.env.MODEL_ID || "mlx-community/Qwen3-4B-Instruct-2507-4bit";
export const SERVE_COMMAND = "./scripts/serve.sh";
export const DOWNLOAD_COMMAND = "./scripts/download-model.sh";

/** Without max_tokens, mlx_lm.server stops at 512. That is why it is always sent. */
export const MAX_TOKENS = 1024;

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** Returns the URL if it points to this machine, and throws if not. */
export function assertLocalUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== "http:" || !LOCAL_HOSTS.has(url.hostname) || url.username || url.password) {
    throw new Error(`MLX_BASE_URL must point to this machine (127.0.0.1). Its host is "${url.host}".`);
  }
  return url;
}

export function mlxBaseUrl(): URL {
  return assertLocalUrl(process.env.MLX_BASE_URL || "http://127.0.0.1:8080");
}

/**
 * Next.js listens on 127.0.0.1, but another page open in the same browser could
 * still send it requests. Only the app itself gets an answer: the Host must be
 * local and the Origin, when there is one, must match it.
 */
export function isOwnRequest(headers: Headers): boolean {
  const host = headers.get("host");
  if (!host) return false;
  if (!LOCAL_HOSTS.has(host.replace(/:\d+$/, ""))) return false;
  const origin = headers.get("origin");
  return origin === null || origin === `http://${host}`;
}

/** The models the server can load, or null if it does not answer. */
export async function listModels(): Promise<string[] | null> {
  // Outside the try: a URL that is not local is a configuration error, not a server that is down.
  const url = new URL("/v1/models", mlxBaseUrl());
  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { data?: { id: string }[] };
    return (body.data ?? []).map((model) => model.id);
  } catch {
    return null;
  }
}

/** What every request sends. The evals use it too, so they score what the chat does. */
export function chatBody(model: string, messages: ChatMessage[]) {
  return {
    model,
    messages,
    max_tokens: MAX_TOKENS,
    // The values the Qwen3 4B Instruct 2507 model card recommends.
    temperature: 0.7,
    top_p: 0.8,
    top_k: 20,
    // Some models reason in a hidden field before they answer, and the screen would
    // look frozen. Templates without this switch ignore it.
    chat_template_kwargs: { enable_thinking: false },
  };
}

/** Asks for a streamed reply. The chat forwards the body as it is. Only the evals change what it sends. */
export function streamChat(
  model: string,
  messages: ChatMessage[],
  signal: AbortSignal,
  changes: { seed?: number; temperature?: number; max_tokens?: number; chat_template_kwargs?: Record<string, unknown> } = {},
): Promise<Response> {
  return fetch(new URL("/v1/chat/completions", mlxBaseUrl()), {
    method: "POST",
    redirect: "error",
    signal,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...chatBody(model, messages), ...changes, stream: true, stream_options: { include_usage: true } }),
  });
}

function hubCache(): string {
  if (process.env.HF_HUB_CACHE) return process.env.HF_HUB_CACHE;
  return join(process.env.HF_HOME || join(homedir(), ".cache", "huggingface"), "hub");
}

/** The model's folder in the Hugging Face cache, or null if it is not downloaded. */
async function snapshotDir(model: string): Promise<string | null> {
  // The id ends up in a path on disk, so only the "author/name" shape is accepted.
  if (!/^[\w-][\w.-]*\/[\w-][\w.-]*$/.test(model)) return null;
  const repo = join(hubCache(), `models--${model.replace("/", "--")}`);
  try {
    const revision = (await readFile(join(repo, "refs", "main"), "utf8")).trim();
    const dir = join(repo, "snapshots", revision);
    await access(join(dir, "config.json"));
    const files = await readdir(dir);
    return files.some((file) => file.endsWith(".safetensors")) ? dir : null;
  } catch {
    return null;
  }
}

/** The exact revision on disk: the name of its folder in the cache. */
export async function modelRevision(model: string): Promise<string | null> {
  const dir = await snapshotDir(model);
  return dir && basename(dir);
}

async function quantizationOf(model: string): Promise<string | null> {
  const dir = await snapshotDir(model);
  if (!dir) return null;
  const config = JSON.parse(await readFile(join(dir, "config.json"), "utf8")) as { quantization?: { bits?: number } };
  return config.quantization?.bits ? `${config.quantization.bits}-bit` : null;
}

/** The version installed in .venv, which is the one scripts/serve.sh starts. */
async function runtimeVersion(): Promise<string | null> {
  try {
    const lib = join(process.cwd(), ".venv", "lib");
    for (const python of await readdir(lib)) {
      const packages = await readdir(join(lib, python, "site-packages"));
      const info = packages.find((name) => /^mlx_lm-.+\.dist-info$/.test(name));
      if (info) return info.slice("mlx_lm-".length, -".dist-info".length);
    }
  } catch {
    // Without .venv there is no version to report.
  }
  return null;
}

export async function readHealth(): Promise<Health> {
  const [models, version, downloaded] = await Promise.all([
    listModels(),
    runtimeVersion(),
    snapshotDir(DEFAULT_MODEL),
  ]);
  const base = { defaultModel: DEFAULT_MODEL, runtimeVersion: version };
  if (!downloaded) return { ...base, status: "model-missing", models: [], fix: DOWNLOAD_COMMAND };
  if (!models) return { ...base, status: "server-down", models: [], fix: SERVE_COMMAND };
  return {
    ...base,
    status: "ready",
    models: await Promise.all(models.map(async (id) => ({ id, quantization: await quantizationOf(id) }))),
    fix: null,
  };
}
