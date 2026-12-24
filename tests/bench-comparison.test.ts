// The arithmetic of the comparison, and the engines against fakes. No model and no network.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { agreement, firstDifference, median, reasonToWait, repeats, report, timing, verdicts, type EngineName, type Result } from "../benches/comparison.ts";
import { parseTime, startLineEngine, startLlama, using } from "../benches/engines.ts";

const STOP = 9;
/** /usr/bin/time -l and pgrep -P behave like this only on a Mac, which is where this is measured. */
const onMac = { skip: process.platform !== "darwin" };

function result(engine: EngineName, tokens: number[], change: Partial<Result> = {}): Result {
  const run = { firstTokenMs: 100, tokensPerSecond: 40, count: 3, tokens: [1, 2, 3] };
  return {
    engine, format: "bf16", version: "1", weights: `w-${engine}`, date: "2026-12-23", mac: "Apple M2 Pro",
    load: { before: 1.5, after: 2.25 },
    memory: { footprintPeakBytes: 1024 ** 3, rssPeakBytes: 2 * 1024 ** 3 },
    timed: [{ prompt: "short", promptTokens: 20, runs: [run, run, { ...run, tokensPerSecond: 90 }] }],
    greedy: [{ prompt: "short", promptTokens: 20, tokens, eos: false, margins: engine === "mlx" ? [5, 0.01, 3] : [] }],
    ...change,
  };
}

test("the walkthrough says what the saved runs say", async () => {
  const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
  const howto = await read("docs/howto/index.html");
  for (const [format, label] of [["bf16", "BF16"], ["4bit", "4 bits"]] as const) {
    const results = await Promise.all((["nano", "mlx", "llama"] as const).map(async (engine): Promise<Result> => JSON.parse(await read(`benches/results/nanoattention/${format}-${engine}.json`))));
    const runs = results.map(({ timed }) => timed.find(({ promptTokens }) => promptTokens === 549)?.runs ?? []);
    const row = (name: string, cells: string[]) => assert.ok(howto.includes(`<tr><th>${name}, ${label}</th>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`), `${name}, ${label}: ${cells.join(", ")}`);
    row("Writing", runs.map((each) => `${median(each.map(({ tokensPerSecond }) => tokensPerSecond)).toFixed(1)} tokens/s`));
    row("First token", runs.map((each) => `${(median(each.map(({ firstTokenMs }) => firstTokenMs)) / 1000).toFixed(1)} s`));
  }
});

test("a tie with MLX's first choice is not a token that was behind it", () => {
  const reply = { tokens: [1, 5, 3], choices: [1, 2, 4], gaps: [0, 0, 0.25], tied: [1, 2, 1] };
  assert.deepEqual(verdicts(reply), { first: 1, tied: 1, behind: 1 });
  const page = report([result("nano", [1, 5, 3])], [{ format: "bf16", replies: [{ engine: "nano", prompt: "short", ...reply }] }]);
  assert.match(page, /\| nanoattention \| 1 \| 1 \| 1 \|/);
});

test("a follow-up of a reply that has since changed is not published", () => {
  const old = { engine: "nano" as const, prompt: "short", tokens: [1, 5, 4], choices: [1, 5, 4], gaps: [0, 0, 0], tied: [1, 1, 1] };
  assert.throws(() => report([result("nano", [1, 5, 3])], [{ format: "bf16", replies: [old] }]), /not followed again/);
});

test("the median holds with an odd, an even and an empty list", () => {
  assert.equal(median([3, 1, 100]), 3);
  assert.equal(median([4, 1, 2, 3]), 2.5);
  assert.throws(() => median([]));
});

test("the first token does not count in the speed", () => {
  const run = timing({ arrivals: [500, 600, 700], count: 3, eos: false, margins: [], tokens: [1, 2, 3] });
  assert.deepEqual([run.firstTokenMs, run.tokensPerSecond], [500, 10]);
  assert.throws(() => timing({ arrivals: [500], count: 1, eos: true, margins: [], tokens: [1] }));
});

test("the first difference is found at the start, in the middle and at the end", () => {
  assert.equal(firstDifference([1, 2, 3], [1, 2, 3]), null);
  assert.equal(firstDifference([7, 2, 3], [1, 2, 3]), 0);
  assert.equal(firstDifference([1, 2, 3], [1, 2, 4]), 2);
  assert.equal(firstDifference([1, 2], [1, 2, 3]), 2, "a reply that ends sooner is not the same");
});

test("two engines that got different prompts are not compared", () => {
  const other = result("nano", [1, 2, 3]);
  if (other.greedy[0]) other.greedy[0].promptTokens = 21;
  assert.throws(() => agreement(result("mlx", [1, 2, 3]), other, "short"), /not the same prompt/);
});

test("a run whose ids are not all known is left out, not counted as the same", () => {
  const run = { firstTokenMs: 1, tokensPerSecond: 1, count: 2 };
  const runs = [{ ...run, tokens: [1, 2] }, { ...run, tokens: [1, 3] }, { ...run, tokens: null }];
  assert.deepEqual(repeats(result("llama", [], { timed: [{ prompt: "short", promptTokens: 20, runs }] })), { same: 1, known: 2 });
});

test("the page gives medians, the first difference with its margin, and what is missing", () => {
  const page = report([result("mlx", [1, 2, 3]), result("nano", [1, 5, 3])]);
  assert.match(page, /Generation, 20-token prompt \| 40\.0 tokens\/s \| 40\.0 tokens\/s/);
  assert.match(page, /Load average, before and after \| 1\.5 and 2\.3 \|/);
  assert.match(page, /\| short \| \*\*1\*\* of 3 \(margin 0\.010\) \| not measured \| not measured \|/);
  assert.match(report([result("mlx", [1, 2]), result("nano", [1, 2])]), /none in 2/);
});

test("nothing is measured next to a server, the evals or other work", () => {
  const quiet = { load: 2, maxLoad: 4, serverIsUp: false, processes: "node benches/run.ts bf16 mlx\nnode server.js" };
  assert.equal(reasonToWait(quiet), null);
  assert.match(reasonToWait({ ...quiet, serverIsUp: true }) ?? "", /8080/);
  assert.match(reasonToWait({ ...quiet, processes: "/opt/node/bin/node evals/judge.ts a" }) ?? "", /judge\.ts is running/);
  assert.match(reasonToWait({ ...quiet, load: 36.97 }) ?? "", /37\.0, over 4/);
});

test("the peaks are read from /usr/bin/time, and a report without them is an error", () => {
  const text = "  2048  maximum resident set size\n  4096  peak memory footprint\n";
  assert.deepEqual(parseTime(text), { rssPeakBytes: 2048, footprintPeakBytes: 4096 });
  assert.throws(() => parseTime("1.00 real"), /did not report/);
});

async function withScript(source: string, use: (file: string) => Promise<void>) {
  const folder = await mkdtemp(join(tmpdir(), "bench-"));
  const file = join(folder, "fake.mjs");
  await writeFile(file, source);
  try {
    await use(file);
  } finally {
    await rm(folder, { recursive: true });
  }
}

const FAKE_SESSION = `
import { createInterface } from "node:readline";
for await (const line of createInterface({ input: process.stdin })) {
  const { id, tokens, max_tokens, reset, stream } = JSON.parse(line);
  if (tokens[0] === 666) process.exit(3);
  if (!reset) throw new Error("the state was not reset");
  const reply = [tokens.length, 2, 3, ${STOP}].slice(0, max_tokens);
  for (const delta of stream ? reply : []) {
    console.log(JSON.stringify({ id, delta }));
    await new Promise((next) => setTimeout(next, 5));
  }
  console.log(JSON.stringify({ id, tokens: reply, eos: reply.length === 4, prefill_seconds: 1 }));
}`;

test("a line engine gives its tokens without the stop token, their times and its memory", onMac, async () => {
  await withScript(FAKE_SESSION, async (file) => {
    const engine = await startLineEngine([process.execPath, file], { stops: [STOP], waitsForReady: false });
    const { footprintPeakBytes, rssPeakBytes } = await using(engine, async () => {
      const timed = await engine.generate([5, 5], 10, true);
      assert.deepEqual([timed.tokens, timed.count, timed.eos, timed.arrivals.length], [[2, 2, 3], 4, true, 4]);
      const quiet = await engine.generate([5], 2, false);
      assert.deepEqual([quiet.tokens, quiet.count, quiet.eos, quiet.arrivals], [[1, 2], 2, false, []]);
    });
    assert.ok(footprintPeakBytes > 1e6 && rssPeakBytes > 1e6);
  });
});

test("an engine that dies in the middle is an error, not a short reply", onMac, async () => {
  await withScript(FAKE_SESSION, async (file) => {
    const engine = await startLineEngine([process.execPath, file], { stops: [STOP], waitsForReady: false });
    await assert.rejects(engine.generate([666], 10, true), /ended/);
  });
});

const FAKE_LLAMA = `
import { createServer } from "node:http";
const server = createServer(async (request, response) => {
  if (request.url === "/health") return response.end("{}");
  let raw = "";
  for await (const piece of request) raw += piece;
  const { prompt, stream, temperature, cache_prompt } = JSON.parse(raw);
  if (temperature !== 0 || cache_prompt !== false) return response.writeHead(400).end("not greedy");
  if (!stream) return response.end(JSON.stringify({ tokens: [1, 2, 3, ${STOP}], stop: true }));
  const held = prompt[0] === 7;
  for (const token of held ? [1, 3] : [1, 2, 3]) {
    response.write("data: " + JSON.stringify({ tokens: [token], stop: false }) + "\\n\\n");
    await new Promise((next) => setTimeout(next, 5));
  }
  response.end("data: " + JSON.stringify({ tokens: [], stop: true, stop_type: "eos", tokens_predicted: 4 }) + "\\n\\n");
});
server.listen(Number(process.argv[process.argv.indexOf("--port") + 1]), "127.0.0.1");
process.on("SIGTERM", () => process.exit(0));`;

test("llama-server's tokens are read whole, and a held-back one is noticed", onMac, async () => {
  await withScript(FAKE_LLAMA, async (file) => {
    const engine = await startLlama([process.execPath, file], [STOP]);
    const { rssPeakBytes } = await using(engine, async () => {
      const timed = await engine.generate([5], 10, true);
      assert.deepEqual([timed.tokens, timed.count, timed.eos, timed.arrivals.length], [[1, 2, 3], 4, true, 3]);
      assert.equal((await engine.generate([7], 10, true)).tokens, null);
      assert.deepEqual((await engine.generate([5], 10, false)).tokens, [1, 2, 3]);
    });
    assert.ok(rssPeakBytes > 1e6);
  });
});

test("an engine is stopped when its measurement fails", onMac, async () => {
  await withScript(FAKE_LLAMA, async (file) => {
    const engine = await startLlama([process.execPath, file], [STOP]);
    await assert.rejects(using(engine, () => Promise.reject(new Error("a bad run"))), /a bad run/);
    await assert.rejects(engine.generate([5], 10, false), "it still answers");
  });
});
