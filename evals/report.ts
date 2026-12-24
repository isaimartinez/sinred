// Turns the saved replies into evals/results/README.md. It judges nothing again.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { formatBytes } from "../lib/metrics.ts";
import type { Mac, ProcessMemory } from "../lib/types.ts";
import { chart } from "./chart.ts";
import { LANGUAGES, TASKS, check, type Case, type Language, type Task } from "./check.ts";

export type Timing = {
  firstTextMs: number | null;
  totalMs: number;
  tokens: number | null;
  tokensPerSecond: number | null;
  promptTokens: number | null;
  /** The second and third tries reuse the prompt of the first, so their first text comes sooner. */
  cachedTokens: number | null;
};

export type Reply = {
  language: Language;
  id: string;
  task: Task;
  seed: number;
  reply: string;
  /** What a model that always reasons wrote before its answer. It is not scored. */
  thinking?: string;
  problems: string[];
  /** null if the request failed. Missing in the runs from before the runner measured. */
  timing?: Timing | null;
};

export type Run = {
  model: string;
  date: string;
  mlxLm: string;
  mlx: string;
  // The runs from before the runner measured do not have these.
  revision?: string | null;
  settings?: Record<string, unknown>;
  mac?: Mac;
  memory?: Pick<ProcessMemory, "rssBytes" | "footprintPeakBytes"> | null;
  replies: Reply[];
};

export const AXES = ["correct", "natural", "follows"] as const;
export type Axis = (typeof AXES)[number];
/** What the judge thinks of one reply, from 1 to 5 on each axis. */
export type Opinion = { why: string } & Record<Axis, number>;
/** opinion is null if the judge did not answer what it was asked. */
export type Verdict = { id: string; seed: number; replyHash: string; opinion: Opinion | null };
export type Judgement = {
  model: string;
  judge: string;
  revision: string | null;
  date: string;
  mlxLm: string;
  mlx: string;
  verdicts: Verdict[];
};

/** The two problems that come from the run and not from the text. */
export const CUT = "cut at the token limit";
export const FAILED = "the request failed: ";

/** Today's verdict on a saved reply. What happened during the run stays. */
export function judgeAgain(reply: Reply, item: Case): string[] {
  if (reply.problems.some((problem) => problem.startsWith(FAILED))) return reply.problems;
  return [...check(item, reply.language, reply.reply), ...reply.problems.filter((problem) => problem === CUT)];
}

const RESULTS = new URL("./results/", import.meta.url);
// The chart is for the models first compared under the same conditions, none of them reasoning.
// With more points the names no longer fit. The table has every model.
const CHARTED = ["Qwen3-4B-Instruct-2507-4bit", "Qwen3-8B-4bit", "gemma-3-4b-it-qat-4bit", "Llama-3.2-3B-Instruct-4bit"];
export const JUDGEMENTS = new URL("./judge/", RESULTS);
// The app shows each model's score next to the composer, and reads it from here.
export const SCORES = new URL("../lib/scores.json", import.meta.url);

const passes = ({ problems }: Reply) => problems.length === 0;

/** Cases where every try passed. A task that works two times out of three does not work. */
export function solidCases(replies: Reply[]): { passed: number; total: number } {
  const groups = Object.values(Object.groupBy(replies, ({ language, id }) => `${language} ${id}`)).map((group) => group ?? []);
  return { passed: groups.filter((group) => group.every(passes)).length, total: groups.length };
}

const score = (replies: Reply[]) => {
  const { passed, total } = solidCases(replies);
  return `${passed} of ${total}`;
};

export function loadRuns(): Run[] {
  return readdirSync(RESULTS)
    .filter((file) => file.endsWith(".json"))
    .map((file) => JSON.parse(readFileSync(new URL(file, RESULTS), "utf8")) as Run)
    .sort((a, b) => a.model.localeCompare(b.model));
}

export function median(values: number[]): number | null {
  const sorted = values.toSorted((a, b) => a - b);
  const [low, high] = [sorted[Math.floor((sorted.length - 1) / 2)], sorted[Math.ceil((sorted.length - 1) / 2)]];
  return low === undefined || high === undefined ? null : (low + high) / 2;
}

/** The speed of every reply, and the wait of the first tries: on the others the prompt was already read. */
export function speedOf(replies: Reply[]): { tokensPerSecond: number | null; firstTextMs: number | null } {
  const first = replies.filter(({ seed }) => seed === 1);
  return {
    tokensPerSecond: median(replies.flatMap(({ timing }) => timing?.tokensPerSecond ?? [])),
    firstTextMs: median(first.flatMap(({ timing }) => timing?.firstTextMs ?? [])),
  };
}

/** What the judge said of each run. Empty if it has not been used. */
export function loadJudgements(): Judgement[] {
  if (!existsSync(JUDGEMENTS)) return [];
  return readdirSync(JUDGEMENTS)
    .filter((file) => file.endsWith(".json") && file !== "calibration.json")
    .map((file) => JSON.parse(readFileSync(new URL(file, JUDGEMENTS), "utf8")) as Judgement);
}

/** The mean on one axis, or "no judge" instead of a number. */
export function judgeCell(judgements: Judgement[], model: string, axis: Axis): string {
  const opinions = judgements.find((judgement) => judgement.model === model)?.verdicts.flatMap(({ opinion }) => opinion ?? []) ?? [];
  if (opinions.length === 0) return "no judge";
  const mean = opinions.reduce((sum, opinion) => sum + opinion[axis], 0) / opinions.length;
  return `${mean.toFixed(1)} of 5, ${opinions.length} replies`;
}

export function writeReport() {
  const runs = loadRuns();
  const judgements = loadJudgements();
  const scores = Object.fromEntries(runs.map(({ model, replies }) => [model, solidCases(replies)]));
  writeFileSync(SCORES, `${JSON.stringify(scores, null, 2)}\n`);
  const name = ({ model }: Run) => model.split("/").at(-1);
  const row = (label: string, cell: (run: Run) => string) => `| ${[label, ...runs.map(cell)].join(" | ")} |`;

  const table = [
    row("", (run) => `${name(run)}`),
    row("---", () => "---"),
    row("**Cases passed, all three tries**", ({ replies }) => `**${score(replies)}**`),
    ...LANGUAGES.map((language) => row(language, ({ replies }) => score(replies.filter((reply) => reply.language === language)))),
    ...TASKS.flatMap((task) =>
      LANGUAGES.filter((language) => runs.some(({ replies }) => replies.some((reply) => reply.task === task && reply.language === language))).map((language) =>
        row(`${task}, ${language}`, ({ replies }) => score(replies.filter((reply) => reply.task === task && reply.language === language))),
      ),
    ),
    row("Replies passed", ({ replies }) => `${replies.filter(passes).length} of ${replies.length}`),
    // Only this one: in the calibration the judge invented flaws on the other two, and code already checks them.
    row("Natural Spanish, by the judge", ({ model }) => judgeCell(judgements, model, "natural")),
    row("Tokens per second, median", ({ replies }) => speedOf(replies).tokensPerSecond?.toFixed(1) ?? "not measured"),
    row("First text, median of the first tries", ({ replies }) => {
      const { firstTextMs } = speedOf(replies);
      return firstTextMs === null ? "not measured" : `${Math.round(firstTextMs)} ms`;
    }),
    row("Peak footprint", ({ memory }) => (memory?.footprintPeakBytes ? formatBytes(memory.footprintPeakBytes) : "not measured")),
    row("Date", ({ date }) => date),
    row("mlx-lm, mlx", ({ mlxLm, mlx }) => `${mlxLm}, ${mlx}`),
  ];

  const points = runs.filter(({ model }) => CHARTED.some((charted) => model.endsWith(`/${charted}`))).flatMap((run) => {
    const { passed, total } = solidCases(run.replies.filter(({ language }) => language === "es-MX"));
    const { tokensPerSecond } = speedOf(run.replies);
    return tokensPerSecond === null ? [] : [{ name: name(run) ?? run.model, passed, total, tokensPerSecond }];
  });
  if (points.length > 0) writeFileSync(new URL("quality-speed.svg", RESULTS), chart(points));

  const cell = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ");
  const short = (text: string) => (text.length > 140 ? `${text.slice(0, 140).trimEnd()}...` : text);
  const failures = runs.map((run) => {
    const failed = Object.values(Object.groupBy(run.replies.filter((reply) => !passes(reply)), ({ language, id }) => `${language} ${id}`))
      // The worst first: the cases that failed every time.
      .toSorted((a, b) => (b?.length ?? 0) - (a?.length ?? 0));
    const lines = failed.map((group) => {
      const [first] = group ?? [];
      if (!first) return "";
      const reasons = [...new Set((group ?? []).flatMap(({ problems }) => problems))].join("; ");
      return `| ${[first.language, first.id, `${group?.length} of 3`, reasons, short(first.reply)].map(cell).join(" | ")} |`;
    });
    return `### ${name(run)}\n\n| Language | Case | Failed | Why | One of the replies |\n| --- | --- | --- | --- | --- |\n${lines.join("\n")}`;
  });

  writeFileSync(
    new URL("README.md", RESULTS),
    `# Eval results\n\nWritten by \`npm run eval\`. Every reply is in the JSON files next to this one. What the cases ask and what they leave out is in [the evals' README](../README.md).\n\n${table.join("\n")}\n\n## What failed\n\n${failures.join("\n\n")}\n`,
  );
}
