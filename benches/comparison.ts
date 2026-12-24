// Pure: the arithmetic of the comparison and the page it writes. It runs nothing.
import type { Followed, Generation, Memory } from "./engines.ts";

export const FORMATS = ["bf16", "4bit"] as const;
export const ENGINES = ["mlx", "llama", "nano"] as const;
export type Format = (typeof FORMATS)[number];
export type EngineName = (typeof ENGINES)[number];

export type TimedRun = { firstTokenMs: number; tokensPerSecond: number; count: number; tokens: number[] | null };
export type Result = {
  engine: EngineName;
  format: Format;
  version: string;
  weights: string;
  date: string;
  mac: string;
  /** The one-minute load average just before the first run and just after the last. */
  load: { before: number; after: number };
  memory: Memory;
  timed: { prompt: string; promptTokens: number; runs: TimedRun[] }[];
  greedy: { prompt: string; promptTokens: number; tokens: number[]; eos: boolean; margins: number[] }[];
};

/** Each engine's greedy replies, written again by MLX. The reply is kept to check that it is still the published one. */
export type Follow = { format: Format; replies: ({ engine: EngineName; prompt: string; tokens: number[] } & Followed)[] };

/** How many tokens were MLX's first choice, how many had exactly the same score as it, and how many had less. */
export function verdicts({ tokens, choices, gaps }: { tokens: number[] } & Followed): { first: number; tied: number; behind: number } {
  const first = tokens.filter((token, i) => token === choices[i]).length;
  const tied = tokens.filter((token, i) => token !== choices[i] && gaps[i] === 0).length;
  return { first, tied, behind: tokens.length - first - tied };
}

export function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const high = sorted[middle];
  if (high === undefined) throw new Error("there is no median of nothing");
  return sorted.length % 2 === 1 ? high : (high + (sorted[middle - 1] ?? high)) / 2;
}

/** The first token has its own number, so the speed counts the others: the same rule as the chat. */
export function timing({ arrivals, count, tokens }: Generation): TimedRun {
  const first = arrivals[0];
  const last = arrivals.at(-1);
  if (first === undefined || last === undefined || last <= first) throw new Error("a timed run needs at least two tokens");
  return {
    firstTokenMs: Math.round(first * 10) / 10,
    // Tokens can share an arrival, so the count is the engine's and not the number of arrivals.
    tokensPerSecond: Math.round(((count - 1) / ((last - first) / 1000)) * 100) / 100,
    count,
    tokens,
  };
}

/** Where two replies stop being the same, counting from 0. Null if they are the same to the end. */
export function firstDifference(a: number[], b: number[]): number | null {
  const shared = Math.min(a.length, b.length);
  for (let i = 0; i < shared; i++) if (a[i] !== b[i]) return i;
  return a.length === b.length ? null : shared;
}

const NAMES: Record<EngineName, string> = { mlx: "MLX", llama: "llama.cpp", nano: "nanoattention" };
const PAIRS: [EngineName, EngineName][] = [["nano", "mlx"], ["nano", "llama"], ["llama", "mlx"]];
const gigabytes = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(2)} GB`;

/** What would spoil a run, or null: the chat's server, the evals, or a Mac busy with something else. */
export function reasonToWait(state: { load: number; maxLoad: number; serverIsUp: boolean; processes: string }): string | null {
  if (state.serverIsUp) return "a model server is listening on 127.0.0.1:8080";
  const evals = /node .*evals\/(run|judge)\.ts/.exec(state.processes);
  if (evals) return `${evals[0]} is running`;
  if (state.load > state.maxLoad) return `the load average is ${state.load.toFixed(1)}, over ${state.maxLoad}`;
  return null;
}

/** One cell per pair of engines and prompt: "256, all the same" or "first at 41 of 256". */
export function agreement(a: Result, b: Result, prompt: string): { at: number | null; length: number } {
  const [one, other] = [a, b].map(({ greedy }) => greedy.find((reply) => reply.prompt === prompt));
  if (!one || !other) throw new Error(`"${prompt}" was not run with both ${a.engine} and ${b.engine}`);
  if (one.promptTokens !== other.promptTokens) throw new Error(`"${prompt}" was not the same prompt for ${a.engine} and ${b.engine}`);
  return { at: firstDifference(one.tokens, other.tokens), length: Math.max(one.tokens.length, other.tokens.length) };
}

/** Whether an engine gave the same tokens in every timed run whose ids are all known. */
export function repeats(result: Result): { same: number; known: number } {
  let same = 0;
  let known = 0;
  for (const { runs } of result.timed) {
    const replies = runs.flatMap(({ tokens }) => (tokens ? [tokens] : []));
    const first = replies[0];
    if (!first) continue;
    known += replies.length;
    same += replies.filter((tokens) => firstDifference(first, tokens) === null).length;
  }
  return { same, known };
}

function followed(results: Result[], follow: Follow): string[] {
  const lines = ["", "MLX was then made to write each reply, to see what it would have chosen at every step:", "", "| Reply of | MLX's first choice | Tied with it | Behind it |", "| --- | --- | --- | --- |"];
  for (const engine of ENGINES) {
    const total = { first: 0, tied: 0, behind: 0 };
    const replies = follow.replies.filter((reply) => reply.engine === engine);
    if (!replies.length) continue;
    for (const reply of replies) {
      const published = results.find((result) => result.engine === engine && result.format === follow.format)?.greedy.find(({ prompt }) => prompt === reply.prompt);
      if (!published || firstDifference(published.tokens, reply.tokens) !== null) throw new Error(`"${reply.prompt}" of ${engine} was measured again and not followed again`);
      const { first, tied, behind } = verdicts(reply);
      total.first += first;
      total.tied += tied;
      total.behind += behind;
    }
    lines.push(`| ${NAMES[engine]}${engine === "mlx" ? ", as a control" : ""} | ${total.first} | ${total.tied} | ${total.behind} |`);
  }
  return lines;
}

export function report(results: Result[], follows: Follow[] = []): string {
  const find = (format: Format, engine: EngineName) => results.find((result) => result.format === format && result.engine === engine);
  const lines = ["# nanoattention against MLX and llama.cpp", "", "Written by `scripts/bench-nanoattention.sh`. The runs and the token ids are in [`results/nanoattention/`](results/nanoattention/)."];
  for (const format of FORMATS) {
    const present = ENGINES.flatMap((engine) => find(format, engine) ?? []);
    const [sample] = present;
    if (!sample) continue;
    lines.push("", `## ${format === "bf16" ? "BF16: the same weights in all three" : "4 bits: llama.cpp has other weights"}`, "");
    lines.push(`| | ${present.map(({ engine }) => NAMES[engine]).join(" | ")} |`, `| --- |${" --- |".repeat(present.length)}`);
    for (const { prompt, promptTokens } of sample.timed) {
      const row = (label: string, value: (runs: TimedRun[]) => string) =>
        lines.push(`| ${label}, ${promptTokens}-token prompt | ${present.map(({ timed }) => value(timed.find((entry) => entry.prompt === prompt)?.runs ?? [])).join(" | ")} |`);
      row("Generation", (runs) => `${median(runs.map(({ tokensPerSecond }) => tokensPerSecond)).toFixed(1)} tokens/s`);
      row("First token", (runs) => `${Math.round(median(runs.map(({ firstTokenMs }) => firstTokenMs)))} ms`);
    }
    lines.push(
      `| Peak footprint | ${present.map(({ memory }) => gigabytes(memory.footprintPeakBytes)).join(" | ")} |`,
      `| Peak resident memory (RSS) | ${present.map(({ memory }) => gigabytes(memory.rssPeakBytes)).join(" | ")} |`,
      `| Timed runs with the same tokens as the first | ${present.map((result) => { const { same, known } = repeats(result); return `${same} of ${known}`; }).join(" | ")} |`,
      `| Load average, before and after | ${present.map(({ load }) => `${load.before.toFixed(1)} and ${load.after.toFixed(1)}`).join(" | ")} |`,
      `| Weights | ${present.map(({ weights }) => `\`${weights}\``).join(" | ")} |`,
      `| Version | ${present.map(({ version }) => version).join(" | ")} |`,
      "", `${sample.mac}. ${[...new Set(present.map(({ date }) => date))].join(", ")}. Medians of ${sample.timed[0]?.runs.length ?? 0} runs.`,
      "", "Greedy decoding, position of the first different token (0 is the first one generated):", "",
      `| Prompt | ${PAIRS.map(([a, b]) => `${NAMES[a]} and ${NAMES[b]}`).join(" | ")} |`, `| --- |${" --- |".repeat(PAIRS.length)}`,
    );
    for (const { prompt } of sample.greedy) {
      const cells = PAIRS.map(([a, b]) => {
        const [one, other] = [find(format, a), find(format, b)];
        if (!one || !other) return "not measured";
        const { at, length } = agreement(one, other, prompt);
        if (at === null) return `none in ${length}`;
        const margin = [one, other].find(({ engine }) => engine === "mlx")?.greedy.find((reply) => reply.prompt === prompt)?.margins[at];
        return `**${at}** of ${length}${margin === undefined ? "" : ` (margin ${margin.toFixed(3)})`}`;
      });
      lines.push(`| ${prompt} | ${cells.join(" | ")} |`);
    }
    const follow = follows.find((entry) => entry.format === format);
    if (follow) lines.push(...followed(results, follow));
  }
  lines.push("", "The margin is how far MLX's first choice was ahead of its second at that position, in log-probability. Close to 0, rounding is enough to change the token. After the first difference each engine is continuing a different text, so later tokens are not compared.", "");
  return lines.join("\n");
}
