// Turns the saved replies into evals/results/README.md. It judges nothing again.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import type { Mac, ProcessMemory } from "../lib/types.ts";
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

/** The two problems that come from the run and not from the text. */
export const CUT = "cut at the token limit";
export const FAILED = "the request failed: ";

/** Today's verdict on a saved reply. What happened during the run stays. */
export function judgeAgain(reply: Reply, item: Case): string[] {
  if (reply.problems.some((problem) => problem.startsWith(FAILED))) return reply.problems;
  return [...check(item, reply.language, reply.reply), ...reply.problems.filter((problem) => problem === CUT)];
}

const RESULTS = new URL("./results/", import.meta.url);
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

export function writeReport() {
  const runs = loadRuns();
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
    row("Date", ({ date }) => date),
    row("mlx-lm, mlx", ({ mlxLm, mlx }) => `${mlxLm}, ${mlx}`),
  ];

  const failures = runs.map((run) => {
    const failed = Object.values(Object.groupBy(run.replies.filter((reply) => !passes(reply)), ({ language, id }) => `${language} ${id}`));
    const lines = failed.map((group) => {
      const [first] = group ?? [];
      if (!first) return "";
      const reasons = [...new Set((group ?? []).flatMap(({ problems }) => problems))].join("; ").replaceAll("|", "\\|");
      return `| ${first.language} | ${first.id} | ${group?.length} of 3 | ${reasons} |`;
    });
    return `### ${name(run)}\n\n| Language | Case | Failed | Why |\n| --- | --- | --- | --- |\n${lines.join("\n")}`;
  });

  writeFileSync(
    new URL("README.md", RESULTS),
    `# Eval results\n\nWritten by \`npm run eval\`. Every reply is in the JSON files next to this one. What the cases ask and what they leave out is in [the evals' README](../README.md).\n\n${table.join("\n")}\n\n## What failed\n\n${failures.join("\n\n")}\n`,
  );
}
