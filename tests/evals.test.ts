// The evals are code, so they have tests: each case has a reply that must pass and
// one that must fail. A checker that stops catching a bad reply fails here.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LANGUAGES, check, loadCases, type Case } from "../evals/check.ts";
import { SCORES, loadRuns, solidCases } from "../evals/report.ts";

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

test("both languages ask for the same tasks", () => {
  const ids = (language: (typeof LANGUAGES)[number]) => loadCases(language).map(({ id, task }) => `${task} ${id}`);
  assert.deepEqual(ids("en"), ids("es-MX"));
  assert.equal(new Set(ids("en")).size, 20);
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

test("the published scores are the ones the saved replies get today", () => {
  const scores = JSON.parse(readFileSync(SCORES, "utf8")) as Record<string, unknown>;
  const runs = loadRuns();
  assert.deepEqual(Object.keys(scores).sort(), runs.map(({ model }) => model).sort());
  for (const { model, replies } of runs) {
    const judged = replies.map((reply) => {
      const item = loadCases(reply.language).find(({ id }) => id === reply.id);
      assert.ok(item, `${reply.id} is not a case any more: run the evals again`);
      const cut = reply.problems.filter((problem) => problem === "cut at the token limit");
      return { ...reply, problems: [...check(item, reply.language, reply.reply), ...cut] };
    });
    assert.deepEqual(solidCases(judged), scores[model], `${model}: run npm run eval:judge`);
  }
});
