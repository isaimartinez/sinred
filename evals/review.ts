// Writes the Spanish cases as a page a person can read and correct.
// Usage: npm run eval:review
import { writeFileSync } from "node:fs";
import { SHARED_TASKS, TASKS, loadCases, type Case, type Task } from "./check.ts";

export const REVIEW = new URL("./cases/es-MX.review.md", import.meta.url);

const TITLES: Record<Task, string> = {
  register: "Tú y usted",
  mexican: "Español de México",
  translate: "Traducción del inglés",
  honesty: "Honestidad",
  language: "Idioma de respuesta",
  extract: "Extraer a JSON",
  summarize: "Resumir",
  rewrite: "Instrucciones y formato",
};

const cell = (value: string) => value.replaceAll("|", "\\|").replaceAll("\n", "<br>");

function row(item: Case, number: number): string {
  const said = (item.before ?? []).map(({ role, content }) => `*${role === "user" ? "Persona" : "Modelo"}:* ${content}`);
  const prompt = [...said, item.ask, ...(item.source === undefined ? [] : [`> ${item.source}`])].join("\n\n");
  return `| ${[`**${number}**<br>\`${item.id}\``, prompt, item.good, item.bad, item.notes ?? ""].map(cell).join(" | ")} |`;
}

export function reviewPage(): string {
  const cases = loadCases("es-MX");
  let number = 0;
  const section = (task: Task) => {
    const rows = cases.filter((item) => item.task === task).map((item) => row(item, ++number));
    return `### ${TITLES[task]}\n\n| Caso | Lo que se le pide | Respuesta que pasa | Respuesta que falla | Nota |\n| --- | --- | --- | --- | --- |\n${rows.join("\n")}`;
  };
  const shared = TASKS.filter((task) => (SHARED_TASKS as readonly Task[]).includes(task));
  const added = TASKS.filter((task) => !shared.includes(task));
  const total = (tasks: Task[]) => cases.filter(({ task }) => tasks.includes(task)).length;
  return `<!-- Written by npm run eval:review from es-MX.json. Do not edit it by hand. -->
# Casos en español de México, para revisar

Son ${cases.length}. Todavía no se ha corrido ningún modelo con los nuevos. En cada caso, revisa:

1. ¿Alguien en México lo pediría así?
2. ¿La respuesta que pasa suena natural?
3. ¿La que falla de verdad está mal?
4. ¿Hay otra respuesta buena que el caso no debería rechazar?

## Nuevos: ${total(added)}

${added.map(section).join("\n\n")}

## Ya existían: ${total(shared)}

Ya se corrieron con Qwen3 4B y 8B. Si cambia uno, cambia su calificación publicada.

${shared.map(section).join("\n\n")}
`;
}

if (import.meta.main) writeFileSync(REVIEW, reviewPage());
