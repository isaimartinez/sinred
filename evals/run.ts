// Runs every case against one model and saves each reply with its verdict and its times.
// Usage: npm run eval -- [model id], with the server started for that same model:
// MODEL_ID=<model id> ./scripts/serve.sh. The memory peak is the process's, so a
// server that already had another model loaded would report the larger of the two.
import { mkdirSync, writeFileSync } from "node:fs";
import { readMac, readProcessMemory } from "../lib/mac.ts";
import { DEFAULT_MODEL, SERVE_COMMAND, chatBody, listModels, modelRevision } from "../lib/mlx.ts";
import { LANGUAGES, loadCases } from "./check.ts";
import { solidCases, writeReport, type Run } from "./report.ts";
import { SEEDS, runCases, settingsFor } from "./runner.ts";

const model = process.argv[2] ?? DEFAULT_MODEL;
const models = await listModels();
if (!models) throw new Error(`The model server does not answer. Start it with ${SERVE_COMMAND}`);
if (!models.includes(model)) throw new Error(`${model} is not on this Mac. The server has: ${models.join(", ")}`);

const cases = LANGUAGES.flatMap((language) => loadCases(language).map((item) => ({ language, item })));
const { replies, runtime } = await runCases(model, cases, console.log);

const [mlxLm = "", mlx = ""] = runtime.split("-");
const { model: _model, messages: _messages, ...settings } = chatBody(model, []);
const memory = await readProcessMemory();
const run: Run = {
  model,
  revision: await modelRevision(model),
  date: new Date().toLocaleDateString("sv"),
  mlxLm,
  mlx,
  settings: { ...settings, ...settingsFor(model), seeds: SEEDS },
  mac: await readMac(),
  memory: memory && { rssBytes: memory.rssBytes, footprintPeakBytes: memory.footprintPeakBytes },
  replies,
};
const results = new URL("./results/", import.meta.url);
mkdirSync(results, { recursive: true });
writeFileSync(new URL(`${model.split("/").at(-1)}.json`, results), `${JSON.stringify(run, null, 2)}\n`);
writeReport();
const { passed, total } = solidCases(replies);
console.log(`\n${passed} of ${total} cases passed, all three tries. The tables are in evals/results/README.md`);
