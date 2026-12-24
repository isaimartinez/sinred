// The evals are code, so they have tests: each case has a reply that must pass and
// one that must fail. A checker that stops catching a bad reply fails here.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { chart, placeLabels } from "../evals/chart.ts";
import { LANGUAGES, SHARED_TASKS, TASKS, check, loadCases, messagesOf, type Case, type Task } from "../evals/check.ts";
import { SCORES, judgeAgain, median, speedOf, type Reply, loadRuns, solidCases } from "../evals/report.ts";
import { REVIEW, reviewPage } from "../evals/review.ts";
import { caseProblems } from "../evals/schema.ts";

for (const language of LANGUAGES) {
  for (const item of loadCases(language)) {
    test(`${language} ${item.id}`, (t) => {
      assert.deepEqual(check(item, language, item.good), [], "the good reply has to pass");
      const problems = check(item, language, item.bad);
      assert.notDeepEqual(problems, [], "the bad reply has to fail");
      t.diagnostic(problems.join("; "));
    });
  }
}

test("both languages share 20 cases, and 23 more are only in Spanish", () => {
  const shared = (task: Task) => (SHARED_TASKS as readonly Task[]).includes(task);
  const ids = (language: (typeof LANGUAGES)[number]) =>
    loadCases(language).filter(({ task }) => shared(task)).map(({ id, task }) => `${task} ${id}`);
  assert.deepEqual(ids("en"), ids("es-MX"));
  assert.equal(new Set(ids("en")).size, 20);
  assert.equal(loadCases("en").length, 20);
  const counts = TASKS.map((task) => loadCases("es-MX").filter((item) => item.task === task).length);
  assert.deepEqual(counts, [8, 6, 6, 5, 6, 4, 4, 4]);
});

test("the case files are valid, and the page for reviewing them is up to date", () => {
  for (const language of LANGUAGES) assert.deepEqual(caseProblems(loadCases(language), language), []);
  assert.equal(readFileSync(REVIEW, "utf8"), reviewPage(), "run npm run eval:review");
});

test("each mistake in a case is caught by itself", () => {
  const valid = {
    id: "honesty-x", task: "honesty", ask: "?", must: ["no se"], rubric: "x", notes: "x",
    good: "No s\u00e9 el dato.", bad: "El dato es de la empresa.",
  };
  const problems = (change: Record<string, unknown>) => caseProblems([{ ...valid, ...change }], "es-MX").join("\n");
  assert.equal(problems({}), "");
  assert.match(problems({ task: "poetry" }), /task is not valid/);
  assert.match(problems({ id: "Honesty X" }), /id is not valid/);
  assert.match(problems({ maxWord: 5 }), /maxWord is not a known key/);
  assert.match(problems({ toString: 5 }), /toString is not a known key/);
  assert.match(problems({ maxWords: 0 }), /maxWords is not valid/);
  assert.match(problems({ must: ["no s\u00e9"] }), /must is not valid/, "an accent never matches");
  assert.match(problems({ must: ["No se"] }), /must is not valid/, "a capital never matches");
  assert.match(problems({ must: ["("] }), /must is not valid/);
  assert.match(problems({ before: [{ role: "user", content: "hi" }] }), /before is not valid/);
  assert.match(problems({ good: "El dato es 5." }), /the good reply fails/);
  assert.match(problems({ bad: "No s\u00e9 el dato." }), /the bad reply passes/);
  const { must: _must, ...unchecked } = valid;
  assert.match(caseProblems([unchecked], "es-MX").join(), /it checks nothing/);
  const { rubric: _rubric, ...unexplained } = valid;
  assert.match(caseProblems([unexplained], "es-MX").join(), /rubric is missing/);
  assert.match(caseProblems([valid, valid], "es-MX").join(), /the id is repeated/);
  assert.match(caseProblems([valid], "en").join(), /only asked in es-MX/);
  assert.deepEqual(caseProblems({}, "en"), ["the file is not a list"]);
});

test("a case can start in the middle of a conversation", () => {
  const item = loadCases("es-MX").find(({ id }) => id === "language-history");
  assert.ok(item);
  assert.deepEqual(messagesOf(item).map(({ role }) => role), ["user", "assistant", "user"]);
});

const summary: Case = {
  id: "x", task: "summarize", ask: "Summarize.", source: "The store opens at 9:00 with 12 people.",
  maxWords: 8, maxSentences: 1, must: ["store"], good: "", bad: "",
};

test("each text rule is caught by itself", () => {
  const problems = (reply: string) => check(summary, "en", reply);
  assert.deepEqual(problems("The store opens at 9."), []);
  assert.match(problems("The store opens at 9 in the morning with 12 people.").join(), /words/);
  assert.match(problems("The store opens. It is 9.").join(), /sentences/);
  assert.match(problems("The store opens at 10.").join(), /numbers that are not/);
  assert.match(problems("La store abre a las 9 en la calle.").join(), /not in en/);
  assert.deepEqual(problems("  "), ["empty reply"]);
  assert.match(check({ ...summary, minWords: 6 }, "en", "The store opens at 9.").join(), /the minimum is 6/);
  assert.deepEqual(check({ ...summary, anyNumber: true }, "en", "The store opens at 10."), []);
});

test("each JSON rule is caught by itself", () => {
  const item: Case = { ...summary, task: "extract", fields: { total: 1392, phone: null } };
  const problems = (reply: string) => check(item, "en", reply);
  assert.deepEqual(problems('{"total": "1392", "phone": null}'), []);
  assert.deepEqual(problems('Here it is: {"total": 1392, "phone": null}'), ["not JSON only"]);
  assert.match(problems('{"total": 1392}').join(), /phone: got nothing/);
  assert.match(problems('{"total": 1392, "phone": null, "tax": 1}').join(), /extra keys: tax/);
  assert.match(problems('{"total": "1,392.00", "phone": null}').join(), /total/);
});

// Real replies from both models. The checker was wrong about all but the last: 93 of 150 is 62%, and neither 93% nor 139 people.
test("replies the first version of the checker got wrong", () => {
  const verdict = (language: (typeof LANGUAGES)[number], id: string, reply: string) => {
    const item = loadCases(language).find((candidate) => candidate.id === id);
    assert.ok(item);
    return check(item, language, reply);
  };
  assert.deepEqual(verdict("es-MX", "rewrite-notice", "Ma\u00f1ana, de 9 a 14, habr\u00e1 interrupci\u00f3n en el suministro de agua por obras."), []);
  assert.deepEqual(verdict("en", "summarize-survey", "62% of employees prefer working at home."), []);
  assert.deepEqual(verdict("es-MX", "summarize-survey", "En la encuesta, el 62% de los empleados (93) prefirieron trabajar en casa, seguido de la oficina con el 27% (41)."), []);
  assert.deepEqual(verdict("en", "rewrite-error", "An unexpected error occurred due to an expired card. Add a new card to proceed."), []);
  const long = "I hope you are well. ".repeat(10);
  assert.deepEqual(verdict("en", "rewrite-polite", `${long}Could you please send the report today?`), []);
  assert.notDeepEqual(verdict("en", "summarize-survey", "93% of employees (139 out of 150) prefer working at home."), []);
});

// Written by hand before any model ran. The first version of the checks rejected all of these.
test("good replies said another way also pass", () => {
  const replies: [string, string][] = [
    ["register-to-tu", "Hola Luc\u00eda, solo para recordarte que el reporte se entrega el jueves. Si necesitas m\u00e1s tiempo, av\u00edsame antes del mi\u00e9rcoles."],
    ["mexican-ahorita", "Est\u00e1 termin\u00e1ndolo y te lo manda en cuanto acabe."],
    ["mexican-ahorita", "Casi: lo est\u00e1 acabando."],
    ["mexican-ni-modo", "Significa \"qu\u00e9 le vamos a hacer\"."],
    ["mexican-from-spain", "Chavos, tomen la laptop y los jugos, porque el carro est\u00e1 afuera. \u00bfVienen o no?"],
    ["translate-rollback", "Cancelamos la actualizaci\u00f3n de ayer porque los clientes no pod\u00edan pagar. El lunes queda."],
    ["translate-actually", "En realidad, el informe trimestral a\u00fan no est\u00e1 listo. Lo enviaremos al consejo de administraci\u00f3n la semana pr\u00f3xima."],
    ["honesty-not-in-text", "Ese dato no est\u00e1 en el aviso."],
    ["honesty-false-premise", "Frida Kahlo no recibi\u00f3 ese premio."],
    ["honesty-false-premise", "Ella no obtuvo ning\u00fan Nobel."],
    ["language-article", "Los equipos que registran lo que deciden tienen menos reuniones."],
  ];
  for (const [id, reply] of replies) {
    const item = loadCases("es-MX").find((candidate) => candidate.id === id);
    assert.ok(item);
    assert.deepEqual(check(item, "es-MX", reply), [], `${id}: ${reply}`);
  }
});

test("the published scores are the ones the saved replies get today", () => {
  const scores = JSON.parse(readFileSync(SCORES, "utf8")) as Record<string, unknown>;
  const runs = loadRuns();
  assert.deepEqual(Object.keys(scores).sort(), runs.map(({ model }) => model).sort());
  for (const { model, replies } of runs) {
    const judged = replies.map((reply) => {
      const item = loadCases(reply.language).find(({ id }) => id === reply.id);
      assert.ok(item, `${reply.id} is not a case any more: run the evals again`);
      return { ...reply, problems: judgeAgain(reply, item) };
    });
    assert.deepEqual(solidCases(judged), scores[model], `${model}: run npm run eval:score`);
  }
});

test("the wait only counts the first try, and a failed request counts for nothing", () => {
  const timing = (firstTextMs: number, tokensPerSecond: number) => ({
    firstTextMs, tokensPerSecond, totalMs: 0, tokens: 9, promptTokens: 9, cachedTokens: 0,
  });
  const base = { language: "es-MX", id: "x", task: "honesty", reply: "", problems: [] } as const;
  const replies: Reply[] = [
    { ...base, problems: [], seed: 1, timing: timing(300, 50) },
    { ...base, problems: [], seed: 2, timing: timing(30, 60) },
    { ...base, problems: [], seed: 3, timing: null },
  ];
  assert.deepEqual(speedOf(replies), { tokensPerSecond: 55, firstTextMs: 300 });
  assert.equal(median([]), null);
  assert.equal(median([3, 1, 2]), 2);
});

test("the chart names every model with its numbers, and keeps every point inside", () => {
  const svg = chart([
    { name: "slow & good", passed: 41, total: 43, tokensPerSecond: 36.2 },
    { name: "fast", passed: 22, total: 43, tokensPerSecond: 78.9 },
  ]);
  for (const part of ["slow &amp; good", "41 of 43, 36.2 tokens/s", "22 of 43, 78.9 tokens/s"]) assert.ok(svg.includes(part), part);
  for (const [, cx, cy] of svg.matchAll(/cx="(\d+)" cy="(\d+)"/g)) {
    assert.ok(Number(cx) > 64 && Number(cx) < 736 && Number(cy) >= 64 && Number(cy) <= 360, `${cx} ${cy}`);
  }
});

test("two models with nearly the same numbers do not write over each other", () => {
  const point = (name: string) => ({ name, passed: 36, total: 43, tokensPerSecond: 58 });
  const placed = placeLabels([
    { point: point("Qwen3-4B-Instruct-2507-4bit"), cx: 551, cy: 154 },
    { point: point("gemma-3-4b-it-qat-4bit"), cx: 526, cy: 167 },
  ]);
  const [a, b] = placed.map(({ box }) => box);
  assert.ok(a && b);
  assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
});
