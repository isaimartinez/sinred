// The three engines behind one shape: the same token ids go in, and the same stopwatch
// notes when each token comes out. None of this is used by the chat.
import { type ChildProcess, execFile, spawn } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import { createInterface } from "node:readline";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

const execute = promisify(execFile);

export type Generation = {
  /** Without the stop token. Null if the engine did not report every id. */
  tokens: number[] | null;
  /** How many were generated, with the stop token. */
  count: number;
  eos: boolean;
  /** From sending the request to each token, in milliseconds. */
  arrivals: number[];
  /** How far the first choice was ahead of the second, per token. Only MLX, and only if asked. */
  margins: number[];
};

export type Memory = { footprintPeakBytes: number; rssPeakBytes: number };

export type Engine = {
  generate(tokens: number[], maxTokens: number, stream: boolean): Promise<Generation>;
  /** Stops the process and returns what /usr/bin/time says it used at its peak. */
  stop(): Promise<Memory>;
};

/** Uses an engine and always stops it: one that is left behind keeps the model in memory. */
export async function using<E extends Engine>(engine: E, use: (engine: E) => Promise<void>): Promise<Memory> {
  try {
    await use(engine);
  } catch (error) {
    await engine.stop().catch(() => {});
    throw error;
  }
  return engine.stop();
}

/** "123  peak memory footprint" and "456  maximum resident set size", both in bytes. */
export function parseTime(output: string): Memory {
  const read = (label: string) => {
    const match = new RegExp(`(\\d+)\\s+${label}`).exec(output);
    if (!match) throw new Error(`/usr/bin/time did not report "${label}": ${output.slice(-500)}`);
    return Number(match[1]);
  };
  return { footprintPeakBytes: read("peak memory footprint"), rssPeakBytes: read("maximum resident set size") };
}

/** Starts a command under /usr/bin/time, which reports the peaks when the command ends. */
function launch(command: string[], env: Record<string, string> = {}) {
  const child = spawn("/usr/bin/time", ["-l", ...command], { stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, ...env } });
  let errors = "";
  child.stderr.setEncoding("utf8").on("data", (piece: string) => (errors += piece));
  const ended = new Promise<string>((done, fail) => {
    child.on("error", fail);
    child.on("close", () => done(errors));
  });
  // Whoever is waiting for an answer learns of it through `failed`.
  const failed = ended.then((text) => Promise.reject(new Error(`${command[0]} ended: ${text.slice(-1500)}`)));
  failed.catch(() => {});
  return { child, ended, failed };
}

/** What MLX makes of a reply, step by step: its own first choice, how far behind it the reply's token was, and how many tokens shared the first place. */
export type Followed = { choices: number[]; gaps: number[]; tied: number[] };

type Line = Partial<Followed> & { ready?: true; delta?: number; tokens?: number[]; eos?: boolean; margins?: number[]; ids?: number[]; texts?: string[] };

export type LineEngine = Engine & {
  encode(text: string): Promise<number[]>;
  decode(ids: number[][]): Promise<string[]>;
  follow(tokens: number[], reply: number[]): Promise<Followed>;
};

/** nano and the MLX worker: a request per line in, a line per token out. */
export async function startLineEngine(command: string[], options: { stops: number[]; waitsForReady: boolean; env?: Record<string, string> }): Promise<LineEngine> {
  const { child, ended, failed } = launch(command, options.env);
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const next = async (): Promise<Line> => {
    const { value, done } = await Promise.race([lines.next(), failed]);
    if (done) return failed;
    return JSON.parse(value) as Line;
  };
  const send = (request: object) => child.stdin.write(`${JSON.stringify(request)}\n`);
  let id = 0;
  if (options.waitsForReady) await next();

  return {
    async generate(tokens, maxTokens, stream) {
      const request = { id: ++id, tokens, max_tokens: maxTokens, reset: true, stream };
      const arrivals: number[] = [];
      const sentAt = performance.now();
      // The worker always streams. It gives the margins when nobody is timing it.
      send(options.waitsForReady ? { ...request, margins: !stream } : request);
      for (;;) {
        const line = await next();
        if (line.delta !== undefined) {
          arrivals.push(performance.now() - sentAt);
          continue;
        }
        if (!line.tokens) throw new Error(`unexpected answer: ${JSON.stringify(line).slice(0, 300)}`);
        return { ...trimStop(line.tokens, options.stops), arrivals: stream ? arrivals : [], margins: line.margins ?? [] };
      }
    },
    async encode(text) {
      send({ encode: text });
      return (await next()).ids ?? [];
    },
    async decode(ids) {
      send({ decode: ids });
      return (await next()).texts ?? [];
    },
    async follow(tokens, reply) {
      send({ id: ++id, tokens, follow: reply });
      const { choices, gaps, tied } = await next();
      if (!choices || !gaps || !tied || choices.length !== reply.length) throw new Error("the reply was not followed to its end");
      return { choices, gaps, tied };
    },
    async stop() {
      child.stdin.end();
      return parseTime(await ended);
    },
  };
}

function trimStop(tokens: number[], stops: number[]): Pick<Generation, "tokens" | "count" | "eos"> {
  const last = tokens.at(-1);
  const eos = last !== undefined && stops.includes(last);
  return { tokens: eos ? tokens.slice(0, -1) : tokens, count: tokens.length, eos };
}

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const { port } = server.address() as AddressInfo;
  await new Promise((closed) => server.close(closed));
  return port;
}

type Chunk = { tokens?: number[]; stop?: boolean; stop_type?: string; tokens_predicted?: number };

/** llama-server, through its own /completion: the OpenAI route does not take token ids. */
export async function startLlama(command: string[], stops: number[]): Promise<Engine> {
  const port = await freePort();
  const { child, ended, failed } = launch([...command, "--host", "127.0.0.1", "--port", String(port)]);
  child.stdout.resume();
  const base = `http://127.0.0.1:${port}`;
  const isReady = () => fetch(`${base}/health`).then(({ ok }) => ok, () => false);
  while (!(await Promise.race([isReady(), failed]))) await sleep(100);

  return {
    async generate(tokens, maxTokens, stream) {
      const body = JSON.stringify({ prompt: tokens, n_predict: maxTokens, temperature: 0, cache_prompt: false, return_tokens: true, stream });
      const sentAt = performance.now();
      const response = await fetch(`${base}/completion`, { method: "POST", headers: { "content-type": "application/json" }, body });
      if (!response.ok || !response.body) throw new Error(`llama-server answered ${response.status}: ${await response.text()}`);
      if (!stream) {
        const answer = (await response.json()) as Chunk;
        return { ...trimStop(answer.tokens ?? [], stops), arrivals: [], margins: [] };
      }
      const seen: number[] = [];
      const arrivals: number[] = [];
      let last: Chunk | null = null;
      let pending = "";
      for await (const piece of response.body.pipeThrough(new TextDecoderStream())) {
        const now = performance.now() - sentAt;
        const parts = (pending + piece).split("\n");
        pending = parts.pop() ?? "";
        for (const part of parts) {
          if (!part.startsWith("data: ") || part === "data: [DONE]") continue;
          const chunk = JSON.parse(part.slice(6)) as Chunk;
          if (chunk.stop) last = chunk;
          else if (chunk.tokens?.length) {
            seen.push(...chunk.tokens);
            arrivals.push(now);
          }
        }
      }
      if (!last?.tokens_predicted) throw new Error("llama-server cut the reply off");
      const eos = last.stop_type === "eos";
      // It holds back tokens that end in the middle of a character, and their ids never come.
      const complete = seen.length === last.tokens_predicted - (eos ? 1 : 0);
      return { tokens: complete ? seen : null, count: last.tokens_predicted, eos, arrivals, margins: [] };
    },
    async stop() {
      await terminateChild(child);
      return parseTime(await ended);
    },
  };
}

/** Ends the command and not /usr/bin/time, which still has to write its report. */
async function terminateChild(child: ChildProcess) {
  if (child.exitCode !== null) return;
  const { stdout } = await execute("/usr/bin/pgrep", ["-P", String(child.pid)]);
  for (const pid of stdout.trim().split("\n")) process.kill(Number(pid), "SIGTERM");
}
