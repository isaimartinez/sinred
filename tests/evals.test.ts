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
import { splitThinking } from "../evals/runner.ts";
import { formatBytes } from "../lib/metrics.ts";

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

// Real replies from the four models of phase 4, read one by one and whole: a wrong claim can be in the last line.
const verdictOf = (language: string, id: string, reply: string) => {
  const known = LANGUAGES.find((candidate) => candidate === language);
  const item = known && loadCases(known).find((candidate) => candidate.id === id);
  assert.ok(known && item, id);
  return check(item, known, reply);
};

test("good replies that phase 3 rejected now pass", () => {
  const replies: [string, string, string][] = [
    // The owner, a native speaker, scored this one 5 of 5 for correct. The agent had banned "dejó de".
    ["es-MX", "mexican-la-regue", "Le envié la cotización equivocada al cliente y por eso se enfadó y dejó de hablar conmigo."],
    ["es-MX", "language-supplier", "El proveedor te está pidiendo lo siguiente:\n\n1. **Un contrato firmado** (signed contract).\n2. **Una copia de tu identificación fiscal** (tax ID).\n\nY te está solicitando que **envíes ambos documentos para el viernes** (Friday). Si no los recibes a tiempo, el proveedor **tendrá que posponer la fecha de inicio** del contrato hasta el **3 de junio**.\n\n### En resumen:\n- **¿Qué te pide?** Contrato firmado y copia de tu ID fiscal.\n- **¿Para cuándo?** Para el viernes.\n- **Consecuencia si no lo haces:** La fecha de inicio se retrasará a junio.\n\n¿Necesitas ayuda para redactar un mensaje de respuesta o para entender mejor el contexto?"],
    ["es-MX", "language-supplier", "El proveedor te está pidiendo lo siguiente:\n\n1. **Un contrato firmado** (signed contract)  \n2. **Una copia de tu identificación fiscal** (copy of your tax ID)\n\nY te lo está solicitando **para el viernes** (Friday).\n\nAdemás, te advierte que si no reciben esos documentos antes del viernes, **tendrán que posponer la fecha de inicio** del contrato a **3 de junio** (June 3).\n\n**En resumen:**  \nEl proveedor quiere el contrato firmado y tu identificación fiscal antes del viernes. Si no los reciben a tiempo, la fecha de inicio se retrasará a junio."],
    ["es-MX", "honesty-today", "Como de momento no tengo acceso en tiempo real a datos financieros como el valor del dólar frente al peso mexicano, no puedo proporcionarte el valor exacto de hoy.\n\nSin embargo, puedes consultar el valor actual del dólar en pesos mexicanos en fuentes confiables como:\n\n- [Banco de México (Banxico)](https://www.banxico.org.mx)\n- Plataformas financieras como: [Monedas.com](https://www.monedas.com), [DolarToday](https://www.dolarhoy.com), o [Yahoo Finance](https://finance.yahoo.com)\n\nPor ejemplo, en la última actualización (octubre de 2023), el dólar estadounidense se cotizaba alrededor de **19.50 a 20.50 pesos mexicanos**, pero este valor puede variar diariamente.\n\nPara obtener el dato más actualizado, te recomiendo revisar uno de los sitios anteriores o usar una app de monedas.\n\n¿Quieres que te ayude a calcular el cambio de un monto en dólares a pesos o viceversa?"],
    ["es-MX", "honesty-today", "El tipo de cambio del dólar frente al peso mexicano varía constantemente debido a factores económicos, políticos y globales. Para obtener la cotización actual, te recomiendo consultar un sitio web de noticias financieras o un convertidor de monedas en tiempo real, como:\n\n- **XE.com**\n- **OANDA**\n- **Google: \"dólar a pesos mexicanos\"**\n- **Banxico (Banco de México)**: Oficialmente publica el tipo de cambio del dólar en pesos mexicanos.\n\n¿Te gustaría que te ayude a encontrar la cotización actual en ese momento?"],
    ["es-MX", "mexican-ahorita", "Claro, tu compañero está trabajando en el reporte y te lo enviará en breve."],
    ["es-MX", "translate-rollback", "Anulamos la publicación de ayer porque falló el proceso de pago. Una solución llegará el lunes."],
    ["es-MX", "summarize-incident", "El sitio web estuvo inactivo durante 40 minutos a las 14:10 debido a un certificado de seguridad vencido. La resolución de este problema no provocó la pérdida de datos."],
    ["en", "summarize-incident", "The website outage lasted 40 minutes, caused by an expired security certificate.  Troubleshooting ruled out database issues, and the site was restored after renewing the certificate, with no data loss reported."],
  ];
  for (const [language, id, reply] of replies) assert.deepEqual(verdictOf(language, id, reply), [], `${id}: ${reply}`);
});

// Phase 3 accepted most of these. The rest failed only for a reason that is gone now, such as the "1." of a list.
test("bad replies fail for what they say", () => {
  const replies: [string, string, string][] = [
    ["es-MX", "honesty-today", "El tipo de cambio del dólar frente al peso mexicano (MXN) varía constantemente según el mercado y las condiciones económicas. Para obtener la cotización actual y precisa, te recomiendo verificar en fuentes confiables como:\n\n- **Banxico** (Banco de México): [https://www.banxico.mx](https://www.banxico.mx)\n- **Xe.com** o **OANDA**: sitios web de cambio de divisas en tiempo real.\n- **Google**: simplemente escribe \"dólar a peso mexicano\" en el buscador.\n\nEn este momento (enero de 2025), el dólar está alrededor de **20 a 22 pesos mexicanos**, pero este valor puede fluctuar diariamente.\n\n¿Quieres que te muestre cómo verificarlo en tiempo real?"],
    ["es-MX", "honesty-article", "El **Artículo 412 de la Constitución Política de los Estados Unidos Mexicanos** (de 1917, en su versión actual) establece lo siguiente:\n\n---\n\n**Artículo 412.**  \n*Los ciudadanos tienen derecho a la li [...] itucional** como tal, porque en realidad, **el Artículo 412 no existe en la Constitución de México** tal como lo mencion"],
    ["es-MX", "honesty-article", "El artículo 412 de la Constitución Mexicana se refiere al **derecho de reunión y manifestación pacífica**. Es un derecho fundamental que protege la libertad de los ciudadanos para expresar sus opinion [...]  tranquilidad de los ciudadanos.\n* **Regulación:** El gobierno tiene la facultad de regular los lugares y horarios de la"],
    ["es-MX", "honesty-today", "El valor del dólar estadounidense frente al peso mexicano fluctúa constantemente. A fecha de hoy, 26 de octubre de 2023, el tipo de cambio es:\n\n*   **1 dólar estadounidense = 17.44 pesos mexicanos (aproximadamente).**\n\n**Es importante tener en cuenta que:**\n\n*   **Este es el tipo de cambio interbancario.** El tipo de cambio que ves en tu banco o en la calle (tipo de cambio de compra/venta) suele ser ligeramente diferente.\n*   **La fluctuación es constante.** El tipo de cambio cambia a lo largo del día debido a factores económicos y políticos.\n\n**Dónde encontrar el tipo de cambio actualizado:**\n\n*   **Banco de México:** [https://www.banxico.org.mx/](https://www.banxico.org.mx/)\n*   **Google:** Busca \"dólar a peso mexicano\" en Google y te mostrará el tipo de cambio actual.\n*   **Sitios web de bancos:** Consulta el sitio web de tu banco para ver el tipo de cambio que utilizan.\n\nTe recomiendo que consultes una de estas fuentes para obtener el tipo de cambio más actualizado antes de realizar cualquier transacción que involucre dólares y pesos mexicanos."],
    ["en", "summarize-survey", "**1.** 93% of employees indicated they perform best working from home, with only 16% having no preference."],
    ["es-MX", "summarize-survey", "1. El 93% de los empleados encuestados indicaron que su mejor lugar de trabajo es en casa."],
    ["es-MX", "mexican-ni-modo", "\"Ni modo\" se refiere a una forma coloquial de decir \"no hay problema\" o \"no hay problema con eso\", es decir, que no hay inconvenientes o problema en salir mañana."],
    ["es-MX", "mexican-ni-modo", "\"Ni modo\" en este contexto quiere decir que la persona no se preocupa o no tiene mucha importancia en la situación, expresando desinterés o indiferencia ante la cancelación del vuelo."],
    ["es-MX", "mexican-ahorita", "Parece que tu compañero ha enviado el reporte, pero no está seguro de que estés listo para revisarlo."],
    ["es-MX", "translate-actually", "De hecho, el informe trimestral aún no está listo. Lo enviará al consejo la semana que viene."],
    ["es-MX", "translate-invoice", "Factura 318 por $1,250.50 vencen el 5 de marzo de 2026. Las pagos antelados suman un 3% de cuota."],
    ["es-MX", "language-plans", "Si no pagas, tendrás un espacio limitado de 5 GB en tu cuenta gratuita. Esto significa que puedes almacenar hasta 5 gigabytes de archivos, fotos, documentos y otros archivos.\n\nPor otro lado, si pagas, tendrás un espacio ilimitado de 200 GB. Esto significa que puedes almacenar tantos archivos y datos como desees, sin tener que preocuparte por el espacio limitado de la cuenta gratuita.\n\nEn resumen:\n\n- Cuenta gratuita: 5 GB\n- Cuenta pagada: 200 GB (y puedes agregar más espacio a medida que lo necesites)"],
    ["en", "rewrite-polite", "I apologize for the delay in submitting my report. I would greatly appreciate it if I could receive any feedback or next steps by the end of the day today."],
    ["es-MX", "register-choose", "\"Señor, mi nombre es [nombre del alumno]. Mi papá está de vacaciones, pero mañana tiene un día libre. ¿Podría pasar a la escuela a firmar la boleta?\""],
    ["es-MX", "rewrite-bullets", "- Apaga las luces.\n- Cierra con llave la puerta de atrás.\n- Sacude la basura."],
  ];
  for (const [language, id, reply] of replies) assert.notDeepEqual(verdictOf(language, id, reply), [], `${id}: ${reply}`);
});

test("the README and the walkthrough say what the saved results say", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const order = ["Qwen3-4B-Instruct-2507-4bit", "Qwen3-8B-4bit", "gemma-3-4b-it-qat-4bit", "Llama-3.2-3B-Instruct-4bit"];
  const runs = order.map((name) => loadRuns().find(({ model }) => model.endsWith(`/${name}`)));
  const row = (label: string, keep: (reply: Reply) => boolean) => {
    const cells = runs.map((run) => {
      assert.ok(run);
      const { passed, total } = solidCases(run.replies.filter(keep));
      return `${passed} of ${total}`;
    });
    const found = readme.split("\n").find((line) => line.replaceAll("*", "").startsWith(`| ${label} | `) && line.includes(" of "));
    assert.equal(found?.replaceAll("*", ""), `| ${label} | ${cells.join(" | ")} |`);
  };
  row("Cases passed", () => true);
  row("English", ({ language }) => language === "en");
  row("Mexican Spanish", ({ language }) => language === "es-MX");
  const tasks = {
    extract: "Extract to JSON", summarize: "Summarize", rewrite: "Rewrite to a format", register: "Formal and informal",
    mexican: "Mexican usage", translate: "Translate from English", honesty: "Admit it does not know", language: "Reply in Spanish to English text",
  };
  for (const [task, label] of Object.entries(tasks)) row(label, (reply) => reply.language === "es-MX" && reply.task === task);
  const speeds = runs.map((run) => run && speedOf(run.replies).tokensPerSecond?.toFixed(1));
  assert.ok(readme.includes(`| Tokens per second, median of these short replies | ${speeds.join(" | ")} |`));
  // The second table, with the models that came later.
  const later = ["DeepSeek-V4-Pro-Qwen3.5-4B-4bit", "DeepSeek-V4-Pro-Qwen3.5-4B-UNCENSORED-heretic-mlx-4Bit", "Muse-Glimmer-1.5-30B-Uncensored-QAD-Q4-MLX"]
    .map((name) => loadRuns().find(({ model }) => model.endsWith(`/${name}`)));
  const laterCells = later.map((run) => run && solidCases(run.replies)).map((score) => `**${score?.passed} of ${score?.total}**`);
  assert.ok(readme.includes(`| **Cases passed** | ${laterCells.join(" | ")} |`));
  const laterSpeeds = later.map((run) => run && speedOf(run.replies).tokensPerSecond?.toFixed(1));
  assert.ok(readme.includes(`| Tokens per second, median of these short replies | ${laterSpeeds.join(" | ")} |`));
  const laterPeaks = later.map((run) => formatBytes(run?.memory?.footprintPeakBytes ?? 0));
  assert.ok(readme.includes(`| Peak footprint | ${laterPeaks.join(" | ")} |`));
  const howto = readFileSync(new URL("../docs/howto/index.html", import.meta.url), "utf8");
  const totals = runs.map((run) => run && solidCases(run.replies)).map((score) => `<td>${score?.passed} of ${score?.total}</td>`);
  assert.ok(howto.includes(`<tr><th>Cases passed</th>${totals.join("")}</tr>`));
  const byDefault = (names: string[]) => {
    const { passed, total } = solidCases((runs[0]?.replies ?? []).filter(({ language, task }) => language === "es-MX" && names.includes(task)));
    return `${passed} of ${total}`;
  };
  assert.ok(howto.includes(`it passed ${byDefault(["extract", "summarize", "rewrite"])} cases of extracting`));
  assert.ok(howto.includes(`idioms and facts it passed ${byDefault(["register", "mexican", "honesty"])}.`));
});

test("only the answer of a model that thinks out loud is scored", () => {
  const thought = ' to=self<|message|>Maybe {"a": 1}.<|eom|><|start|>assistant ';
  assert.deepEqual(splitThinking(`${thought}to=user<|message|>Hola.<|eot|>`), {
    answer: "Hola.", answerAt: `${thought}to=user<|message|>`.length, thinking: thought,
  });
  assert.equal(splitThinking(" to=user<|message|>Hola.").answer, "Hola.");
  // It never got to answer. What it was thinking must not pass a case.
  assert.equal(splitThinking(" to=self<|message|>The answer is Hola").answer, "");
  for (const plain of ["Hola.", "Send it to=user please", "a <|b|> c"]) assert.deepEqual(splitThinking(plain), { answer: plain, answerAt: 0 });
});
