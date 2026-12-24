// Runs every case against one model and saves each reply with its verdict.
// Usage, with ./scripts/serve.sh running: npm run eval -- [model id]
import { mkdirSync, writeFileSync } from "node:fs";
import { DEFAULT_MODEL, SERVE_COMMAND, chatBody, listModels, mlxBaseUrl } from "../lib/mlx.ts";
import { LANGUAGES, check, loadCases, messagesOf } from "./check.ts";
import type { ChatMessage } from "../lib/types.ts";
import { writeReport, type Reply, type Run } from "./report.ts";

// The chat answers with some randomness, so one try says little. The seeds are fixed
// so that a second run on the same versions can be compared with the first.
const SEEDS = [1, 2, 3];

type Completion = {
  system_fingerprint: string;
  choices: { message: { content?: string }; finish_reason: string }[];
};

async function ask(model: string, messages: ChatMessage[], seed: number): Promise<Completion> {
  const response = await fetch(new URL("/v1/chat/completions", mlxBaseUrl()), {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...chatBody(model, messages), seed }),
  });
  if (!response.ok) throw new Error(`The model server answered ${response.status}: ${await response.text()}`);
  return (await response.json()) as Completion;
}

const model = process.argv[2] ?? DEFAULT_MODEL;
const models = await listModels();
if (!models) throw new Error(`The model server does not answer. Start it with ${SERVE_COMMAND}`);
if (!models.includes(model)) throw new Error(`${model} is not on this Mac. The server has: ${models.join(", ")}`);

const replies: Reply[] = [];
let runtime = "";
for (const language of LANGUAGES) {
  for (const item of loadCases(language)) {
    const verdicts: string[] = [];
    for (const seed of SEEDS) {
      const { choices, system_fingerprint } = await ask(model, messagesOf(item), seed);
      const text = choices[0]?.message.content ?? "";
      const problems = check(item, language, text);
      if (choices[0]?.finish_reason === "length") problems.push("cut at the token limit");
      runtime = system_fingerprint;
      replies.push({ language, id: item.id, task: item.task, seed, reply: text, problems });
      verdicts.push(problems.length === 0 ? "ok" : `FAIL (${problems.join("; ")})`);
    }
    console.log(`${language.padEnd(6)}${item.id.padEnd(22)}${verdicts.join("  ")}`);
  }
}

const [mlxLm = "", mlx = ""] = runtime.split("-");
const run: Run = { model, date: new Date().toLocaleDateString("sv"), mlxLm, mlx, replies };
const results = new URL("./results/", import.meta.url);
mkdirSync(results, { recursive: true });
writeFileSync(new URL(`${model.split("/").at(-1)}.json`, results), `${JSON.stringify(run, null, 2)}\n`);
writeReport();
const passed = replies.filter(({ problems }) => problems.length === 0).length;
console.log(`\n${passed} of ${replies.length} replies passed. The tables are in evals/results/README.md`);
