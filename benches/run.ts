// Measures one engine with one format and saves the raw result.
// Usage: node benches/run.ts <bf16|4bit> <mlx|llama|nano>
//        node benches/run.ts <bf16|4bit> follow   (MLX goes over the replies of all)
//        node benches/run.ts report
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { loadavg } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { ENGINES, FORMATS, reasonToWait, report, timing, type EngineName, type Follow, type Format, type Result } from "./comparison.ts";
import { startLineEngine, startLlama, using, type Engine } from "./engines.ts";

const RUNS = 5;
const TIMED_TOKENS = 128;
const GREEDY_TOKENS = 256;
/** Room for the longest prompt and its reply, the same for the engines that reserve it. */
const CONTEXT = 2048;
/** Over this one-minute load average the speeds would be those of a busy Mac. */
const MAX_LOAD = Number(process.env.MAX_LOAD ?? 4);
/** The engine that ran before leaves some load behind. It is given this long to go down. */
const PATIENCE_MS = Number(process.env.PATIENCE_MINUTES ?? 3) * 60_000;
const FOLDER = "benches/results/nanoattention";
const VENV = process.env.VENV ?? ".venv";
const NANO = join(process.env.NANO_HOME ?? ".cache/nanoattention", "src/zig-out/bin/nano");

const MLX_WEIGHTS: Record<Format, string> = { bf16: "models/nanbeige-bf16", "4bit": "models/nanbeige-4bit" };
const GGUF: Record<Format, string> = {
  bf16: "models/nanbeige-bf16-gguf/Nanbeige4.3-3B-BF16.gguf",
  "4bit": "models/nanbeige-q4-gguf/Nanbeige4.3-3B-Q4_K_M.gguf",
};

const execute = promisify(execFile);
const output = async (command: string, args: string[]) => {
  const { stdout, stderr } = await execute(command, args);
  return (stdout || stderr).trim();
};

const oneMinuteLoad = () => Math.round((loadavg()[0] ?? 0) * 100) / 100;

/** Waits its turn. It gives up with the reason, and never measures on a busy Mac. */
async function waitForQuiet(maxLoad = MAX_LOAD): Promise<void> {
  const until = Date.now() + PATIENCE_MS;
  for (;;) {
    const serverIsUp = await output("/usr/sbin/lsof", ["-nP", "-tiTCP:8080", "-sTCP:LISTEN"]).then((pids) => pids !== "", () => false);
    const reason = reasonToWait({ load: oneMinuteLoad(), maxLoad, serverIsUp, processes: await output("/bin/ps", ["-Ao", "command"]) });
    if (!reason) return;
    if (Date.now() > until) throw new Error(`Nothing was measured: ${reason}.`);
    await sleep(5000);
  }
}

type Prompt = { id: string; timed: boolean; tokens: number[] };
type Prepared = { stops: number[]; prompts: Prompt[] };

const startMlx = (format: Format, stops: number[]) =>
  startLineEngine([`${VENV}/bin/python`, "benches/mlx-worker.py", MLX_WEIGHTS[format]], { stops, waitsForReady: true, env: { HF_HUB_OFFLINE: "1", PYTHONDONTWRITEBYTECODE: "1" } });

/** The ids are made once, by the model's own tokenizer, and every engine gets the same ones. */
async function prepare(format: Format): Promise<Prepared> {
  const config = JSON.parse(await readFile(join(MLX_WEIGHTS[format], "config.json"), "utf8")) as { eos_token_id: number | number[] };
  const stops = [config.eos_token_id].flat();
  const file = `${FOLDER}/prompts.json`;
  if (existsSync(file)) return { stops, prompts: JSON.parse(await readFile(file, "utf8")) as Prompt[] };
  const texts = JSON.parse(await readFile("benches/prompts.json", "utf8")) as { id: string; timed: boolean; text: string }[];
  const prompts: Prompt[] = [];
  await using(await startMlx(format, stops), async (worker) => {
    for (const { id, timed, text } of texts) prompts.push({ id, timed, tokens: await worker.encode(text) });
  });
  await mkdir(FOLDER, { recursive: true });
  await writeFile(file, `${JSON.stringify(prompts)}\n`);
  return { stops, prompts };
}

async function start(engine: EngineName, format: Format, stops: number[]): Promise<{ engine: Engine; version: string; weights: string }> {
  if (engine === "mlx") {
    const version = await output(`${VENV}/bin/python`, ["-c", "from importlib.metadata import version as v; print('mlx-lm', v('mlx-lm') + ', mlx', v('mlx'))"]);
    return { engine: await startMlx(format, stops), version, weights: MLX_WEIGHTS[format] };
  }
  if (engine === "llama") {
    const version = /version: .+/.exec(await output("llama-server", ["--version"]))?.[0].slice(9) ?? "unknown";
    const command = ["llama-server", "-m", GGUF[format], "-c", String(CONTEXT), "-np", "1", "-ngl", "99", "--offline", "--no-ui", "--cache-ram", "0"];
    return { engine: await startLlama(command, stops), version, weights: GGUF[format] };
  }
  // Its own tuned settings for this model, which `nano run` also uses. A session does not pick them by itself.
  const command = ["sandbox-exec", "-p", "(version 1)(allow default)(deny network*)", NANO, "session", MLX_WEIGHTS[format], "--context", String(CONTEXT), "--knobs", "nanbeige"];
  const commit = await output("git", ["-C", join(NANO, "../../.."), "rev-parse", "--short=9", "HEAD"]);
  return { engine: await startLineEngine(command, { stops, waitsForReady: false }), version: `${await output(NANO, ["--version"])}, commit ${commit}`, weights: MLX_WEIGHTS[format] };
}

async function measure(format: Format, name: EngineName): Promise<Result> {
  const { stops, prompts } = await prepare(format);
  await waitForQuiet();
  const before = oneMinuteLoad();
  const { engine, version, weights } = await start(name, format, stops);
  const timed = prompts.filter((prompt) => prompt.timed);
  const result: Omit<Result, "memory" | "load"> = {
    engine: name, format, version, weights,
    date: new Date().toLocaleDateString("sv"),
    mac: `${await output("/usr/sbin/sysctl", ["-n", "machdep.cpu.brand_string"])}, ${Number(await output("/usr/sbin/sysctl", ["-n", "hw.memsize"])) / 1024 ** 3} GB, macOS ${await output("/usr/bin/sw_vers", ["-productVersion"])}`,
    timed: timed.map(({ id, tokens }) => ({ prompt: id, promptTokens: tokens.length, runs: [] })),
    greedy: [],
  };
  const memory = await using(engine, async () => {
    // The first run of each prompt compiles kernels and touches the weights. It is not counted.
    for (const { tokens } of timed) await engine.generate(tokens, 16, true);
    // The prompts take turns, so that heat or a background task does not fall on only one.
    for (let run = 1; run <= RUNS; run++) {
      for (const [i, { id, tokens }] of timed.entries()) {
        const measured = timing(await engine.generate(tokens, TIMED_TOKENS, true));
        if (measured.count !== TIMED_TOKENS) throw new Error(`"${id}" stopped after ${measured.count} tokens, so its speed cannot be compared`);
        result.timed[i]?.runs.push(measured);
        console.log(`${format} ${name} ${id} run ${run}: ${measured.tokensPerSecond.toFixed(1)} tokens/s, first token ${measured.firstTokenMs} ms`);
      }
    }
    for (const { id, tokens } of prompts) {
      const { tokens: reply, eos, margins } = await engine.generate(tokens, GREEDY_TOKENS, false);
      if (!reply) throw new Error(`"${id}" came back without all its ids`);
      result.greedy.push({ prompt: id, promptTokens: tokens.length, tokens: reply, eos, margins });
    }
  });
  return { ...result, load: { before, after: oneMinuteLoad() }, memory };
}

const readJson = async <T>(name: string) => JSON.parse(await readFile(join(FOLDER, name), "utf8")) as T;
/** What has been saved so far, of every engine or of every follow-up. */
async function saved<T>(names: readonly string[], formats: readonly Format[] = FORMATS): Promise<T[]> {
  const files = formats.flatMap((format) => names.map((name) => `${format}-${name}.json`));
  return Promise.all(files.filter((file) => existsSync(join(FOLDER, file))).map((file) => readJson<T>(file)));
}

/** Nothing is timed here, so a busy Mac does not matter. A second model in memory does. */
async function follow(format: Format): Promise<Follow> {
  const { stops, prompts } = await prepare(format);
  const results = await saved<Result>(ENGINES, [format]);
  await waitForQuiet(Infinity);
  const replies: Follow["replies"] = [];
  await using(await startMlx(format, stops), async (worker) => {
    for (const { engine, greedy } of results) {
      for (const { prompt, tokens } of greedy) {
        const asked = prompts.find(({ id }) => id === prompt)?.tokens;
        if (!asked) throw new Error(`"${prompt}" is no longer in the prompts`);
        replies.push({ engine, prompt, tokens, ...(await worker.follow(asked, tokens)) });
      }
    }
  });
  return { format, replies };
}

const [first, second] = process.argv.slice(2);
if (first === "report") {
  await writeFile("benches/nanoattention.md", report(await saved<Result>(ENGINES), await saved<Follow>(["follow"])));
  console.log("Written to benches/nanoattention.md");
} else {
  const format = FORMATS.find((value) => value === first);
  const engine = ENGINES.find((value) => value === second);
  if (!format || (!engine && second !== "follow")) throw new Error(`Usage: node benches/run.ts <${FORMATS.join("|")}> <${ENGINES.join("|")}|follow>, or report`);
  const result = engine ? await measure(format, engine) : await follow(format);
  await writeFile(`${FOLDER}/${format}-${second}.json`, `${JSON.stringify(result)}\n`);
}
