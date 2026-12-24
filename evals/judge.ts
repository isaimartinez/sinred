// Judges the saved replies again with the cases as they are now, without a model.
// For when a check was wrong: the replies stay the same, only the verdict changes.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { check, loadCases } from "./check.ts";
import { solidCases, writeReport, type Run } from "./report.ts";

const results = new URL("./results/", import.meta.url);
const cases = { en: loadCases("en"), "es-MX": loadCases("es-MX") };

for (const file of readdirSync(results).filter((name) => name.endsWith(".json"))) {
  const run = JSON.parse(readFileSync(new URL(file, results), "utf8")) as Run;
  const before = solidCases(run.replies).passed;
  for (const reply of run.replies) {
    const item = cases[reply.language].find(({ id }) => id === reply.id);
    if (!item) throw new Error(`There is no case ${reply.language} ${reply.id} any more. Run the evals again.`);
    const cut = reply.problems.filter((problem) => problem === "cut at the token limit");
    reply.problems = [...check(item, reply.language, reply.reply), ...cut];
  }
  writeFileSync(new URL(file, results), `${JSON.stringify(run, null, 2)}\n`);
  const after = solidCases(run.replies);
  console.log(`${file}: ${before} cases passed before, ${after.passed} of ${after.total} now`);
}
writeReport();
