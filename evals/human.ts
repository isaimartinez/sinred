// A sheet with 10 replies for a person to score, to know how far to trust the judge.
// Usage: npm run eval:human. The first time it writes the sheet. Once it is filled in, it compares.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { TASKS, loadCases, promptOf, type Case } from "./check.ts";
import { hashOf, needsJudge } from "./judge.ts";
import { AXES, loadJudgements, loadRuns, type Axis, type Judgement, type Run } from "./report.ts";

export const SHEET = new URL("./results/human-check.md", import.meta.url);
const SIZE = 10;

type Pick = { model: string; item: Case; reply: string };
type Scores = Record<Axis, number>;

/** Ten replies spread over the tasks and the models. The same runs always give the same ten. */
export function sample(runs: Run[], cases: Case[]): Pick[] {
  const all = runs.flatMap((run) =>
    cases.filter(needsJudge).flatMap((item): Pick[] => {
      const saved = run.replies.find(({ language, id, seed }) => language === "es-MX" && id === item.id && seed === 1);
      return saved && saved.reply !== "" ? [{ model: run.model, item, reply: saved.reply }] : [];
    }),
  );
  const shuffled = all.sort((a, b) => hashOf(a.model + a.item.id).localeCompare(hashOf(b.model + b.item.id)));
  const byTask = TASKS.map((task) => shuffled.filter(({ item }) => item.task === task));
  const picked: Pick[] = [];
  const timesPicked = (model: string) => picked.filter((pick) => pick.model === model).length;
  while (picked.length < SIZE && byTask.some((group) => group.length > 0)) {
    for (const group of byTask) {
      // Not the same case twice, and the model with the fewest replies so far goes first.
      const [next] = group
        .filter(({ item }) => !picked.some((pick) => pick.item.id === item.id))
        .sort((a, b) => timesPicked(a.model) - timesPicked(b.model));
      if (!next || picked.length === SIZE) {
        group.length = 0;
        continue;
      }
      picked.push(next);
    }
  }
  return picked;
}

const quote = (text: string) => text.split("\n").map((part) => `> ${part}`).join("\n");

/** The sheet does not say which model wrote each reply, nor what the judge thought. */
export function sheet(picks: Pick[]): string {
  const blocks = picks.map(({ item, reply }, i) =>
    `## ${i + 1}. ${item.id}\n\n<!-- ${hashOf(reply)} -->\n**Se le pidió:**\n\n${quote([...(item.before ?? []).map(({ content }) => content), promptOf(item)].join("\n\n"))}\n\n**Contestó:**\n\n${quote(reply)}\n\nCorrecta: _\nNatural: _\nCumple: _`,
  );
  return `# Revisión humana de ${picks.length} respuestas

Cambia cada \`_\` por un número del 1 al 5. 5 es lo que escribiría una persona con cuidado, 3 se puede usar pero tiene una falla, 1 está mal.

- **Correcta:** los datos y el sentido están bien, y no inventa nada.
- **Natural:** se lee como español escrito en México.
- **Cumple:** hace todo lo que se le pidió y nada más.

${blocks.join("\n\n")}
`;
}

/** The person's scores by reply. null while any is missing: half a sheet proves nothing. */
export function readSheet(text: string): Map<string, Scores> | null {
  const scores = new Map<string, Scores>();
  for (const block of text.split(/^## /m).slice(1)) {
    const hash = /<!-- ([0-9a-f]{12}) -->/.exec(block)?.[1];
    const score = (label: string) => Number(new RegExp(`^${label}: ([1-5])\\s*$`, "m").exec(block)?.[1]);
    const got = { correct: score("Correcta"), natural: score("Natural"), follows: score("Cumple") };
    if (!hash || Object.values(got).some(Number.isNaN)) return null;
    scores.set(hash, got);
  }
  return scores.size > 0 ? scores : null;
}

/** For each axis, in how many replies the judge is within one point of the person. */
export function agreement(human: Map<string, Scores>, judgements: Judgement[]): Record<Axis, { close: number; same: number; total: number }> {
  const verdicts = new Map(judgements.flatMap((judgement) => judgement.verdicts.map(({ replyHash, opinion }) => [replyHash, opinion] as const)));
  const pairs = [...human].flatMap(([hash, scores]) => {
    const opinion = verdicts.get(hash);
    return opinion ? [{ scores, opinion }] : [];
  });
  const result = (axis: Axis) => {
    const gaps = pairs.map(({ scores, opinion }) => Math.abs(scores[axis] - opinion[axis]));
    return { close: gaps.filter((gap) => gap <= 1).length, same: gaps.filter((gap) => gap === 0).length, total: gaps.length };
  };
  return { correct: result("correct"), natural: result("natural"), follows: result("follows") };
}

if (import.meta.main) {
  // A sheet that exists is never written again: it may hold someone's work.
  if (!existsSync(SHEET)) {
    writeFileSync(SHEET, sheet(sample(loadRuns(), loadCases("es-MX"))));
    console.log("The sheet is in evals/results/human-check.md. Fill it in and run this again.");
  } else {
    const human = readSheet(readFileSync(SHEET, "utf8"));
    if (!human) console.log("The sheet still has scores to fill in.");
    else {
      const result = agreement(human, loadJudgements());
      for (const axis of AXES) {
        const { close, same, total } = result[axis];
        console.log(`${axis.padEnd(8)} same score in ${same} of ${total}, within one point in ${close}`);
      }
    }
  }
}
