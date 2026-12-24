// The judge and the human check, without a model: what is asked, what is accepted and how it is compared.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { loadCases, type Case } from "../evals/check.ts";
import { agreement, readSheet, sample, sheet } from "../evals/human.ts";
import { JUDGE_MODEL, hashOf, judge, judgePrompt, loadPairs, needsJudge, parseOpinion } from "../evals/judge.ts";
import { judgeCell, loadJudgements, loadRuns, type Judgement, type Reply, type Run } from "../evals/report.ts";

const cases = loadCases("es-MX");
const find = (id: string): Case => {
  const item = cases.find((candidate) => candidate.id === id);
  assert.ok(item);
  return item;
};

test("the judge only reads what code cannot settle", () => {
  const read = cases.filter(needsJudge);
  assert.equal(read.length, 32);
  assert.ok(!needsJudge(find("extract-trip")), "JSON");
  assert.ok(!needsJudge(find("register-mixed")), "one right answer");
});

test("the judge sees the whole conversation, the rubric and the reply", () => {
  const prompt = judgePrompt(find("language-history"), "Una respuesta.");
  for (const part of ["PERSON: What is a mutex?", "ASSISTANT: A mutex is", "Una respuesta.", "Cambia al espa\u00f1ol"]) {
    assert.ok(prompt.includes(part), part);
  }
  assert.ok(!judgePrompt(find("rewrite-polite"), "x").includes("undefined"), "the first 20 cases have no rubric");
});

test("the prompt does not give away the words the judge is calibrated with", () => {
  const wordsOf = (text: string) => new Set(text.toLowerCase().match(/\p{L}{4,}/gu) ?? []);
  const examples = /\(([^)]*)\) or Argentina \(([^)]*)\)/.exec(judgePrompt(find("rewrite-polite"), "x"));
  assert.ok(examples);
  const given = wordsOf(examples.slice(1).join(" "));
  assert.ok(given.size >= 4);
  assert.equal(loadPairs().length, 10);
  for (const { id, bad } of loadPairs()) for (const word of wordsOf(bad)) assert.ok(!given.has(word), `${id}: ${word}`);
});

test("an answer that is not exactly the one asked for is not a score", () => {
  const valid = { why: "Bien.", correct: 5, natural: 4, follows: 5 };
  const parse = (value: unknown) => parseOpinion(JSON.stringify(value));
  assert.deepEqual(parse(valid), valid);
  assert.deepEqual(parseOpinion(`\`\`\`json\n${JSON.stringify(valid)}\n\`\`\``), valid);
  assert.equal(parse({ ...valid, natural: 6 }), null);
  assert.equal(parse({ ...valid, natural: 0 }), null, "the example in the prompt, copied");
  assert.equal(parse({ ...valid, natural: 4.5 }), null);
  assert.equal(parse({ ...valid, natural: "4" }), null);
  assert.equal(parse({ ...valid, why: " " }), null);
  assert.equal(parse({ ...valid, extra: 1 }), null);
  assert.equal(parse([valid]), null);
  assert.equal(parseOpinion(`Here it is: ${JSON.stringify(valid)}`), null);
});

test("the judge is asked at temperature 0, and a bad answer gives no opinion", async () => {
  let sent: { temperature?: number; seed?: number } = {};
  const server = createServer(async (request, response) => {
    let raw = "";
    for await (const piece of request) raw += piece;
    sent = JSON.parse(raw) as typeof sent;
    const chunk = (data: unknown) => `data: ${JSON.stringify(data)}\n\n`;
    response.end(chunk({ choices: [{ delta: { content: "It is fine." } }] }) + chunk({ choices: [{ delta: {}, finish_reason: "stop" }] }));
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  process.env.MLX_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const { opinion } = await judge(JUDGE_MODEL, find("rewrite-polite"), "Hola.");
    assert.equal(opinion, null);
    assert.equal(sent.temperature, 0);
  } finally {
    delete process.env.MLX_BASE_URL;
    server.close();
    server.closeAllConnections();
  }
});

test("the report says when there is no judge", () => {
  const opinion = { why: "x", correct: 5, natural: 3, follows: 5 };
  const judgement = {
    model: "a/b", verdicts: [
      { id: "x", seed: 1, replyHash: "1", opinion },
      { id: "y", seed: 1, replyHash: "2", opinion: { ...opinion, natural: 4 } },
      { id: "z", seed: 1, replyHash: "3", opinion: null },
    ],
  } as Judgement;
  assert.equal(judgeCell([judgement], "a/b", "natural"), "3.5 of 5, 2 replies");
  assert.equal(judgeCell([judgement], "c/d", "natural"), "no judge");
  assert.equal(judgeCell([], "a/b", "natural"), "no judge");
});

test("saved opinions are about the replies that are saved today", () => {
  const runs = loadRuns();
  for (const { model, judge: who, verdicts } of loadJudgements()) {
    const run = runs.find((candidate) => candidate.model === model);
    assert.ok(run, `${model} has opinions and no run`);
    assert.notEqual(who, model, "a model does not judge itself");
    for (const { id, seed, replyHash } of verdicts) {
      const saved: Reply | undefined = run.replies.find((reply) => reply.language === "es-MX" && reply.id === id && reply.seed === seed);
      assert.equal(saved && hashOf(saved.reply), replyHash, `${model} ${id}: run npm run eval:judge`);
    }
  }
});

// Two made-up runs, where every model answers with the case's own good reply.
const runs = ["a/one", "b/two"].map((model): Run => ({
  model, date: "", mlxLm: "", mlx: "",
  replies: cases.map((item) => ({ language: "es-MX", id: item.id, task: item.task, seed: 1, reply: `${item.good} (${model})`, problems: [] })),
}));

test("the sheet has ten different cases from every task the judge reads, and both models", () => {
  const picks = sample(runs, cases);
  assert.equal(new Set(picks.map(({ item }) => item.id)).size, 10);
  assert.deepEqual([...new Set(picks.map(({ item }) => item.task))].sort(), ["honesty", "language", "mexican", "register", "rewrite", "summarize", "translate"]);
  const byModel = runs.map(({ model }) => picks.filter((pick) => pick.model === model).length);
  assert.ok(Math.max(...byModel) - Math.min(...byModel) <= 1, `uneven: ${byModel.join(", ")}`);
  assert.deepEqual(sample(runs, cases), picks, "the same runs give the same ten");
});

test("the sheet hides the model, and only counts when it is complete", () => {
  const picks = sample(runs, cases).map((pick) => ({ ...pick, reply: pick.item.good }));
  const empty = sheet(picks);
  assert.ok(!empty.includes("a/one") && !empty.includes("b/two"));
  assert.equal(readSheet(empty), null);
  const filled = empty.replaceAll(/^(Correcta|Natural|Cumple): _$/gm, "$1: 4");
  assert.equal(readSheet(filled)?.size, 10);
  assert.equal(readSheet(filled.replace("Natural: 4", "Natural: 7")), null);
  assert.equal(readSheet(filled.replace("Natural: 4", "Natural: _")), null);
});

test("the comparison counts equal scores and near ones", () => {
  const scores = (n: number) => ({ correct: n, natural: n, follows: n });
  const judgement = {
    model: "a/b",
    verdicts: [5, 4, 1].map((n, i) => ({ id: "x", seed: 1, replyHash: String(i), opinion: { why: "x", ...scores(n) } })),
  } as Judgement;
  const human = new Map([["0", scores(5)], ["1", scores(5)], ["2", scores(5)], ["not judged", scores(5)]]);
  assert.deepEqual(agreement(human, [judgement]).natural, { close: 2, same: 1, total: 3 });
});
