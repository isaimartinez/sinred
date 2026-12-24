// Asks the model one thing at a time and measures each reply the way the chat does.
import { SERVE_COMMAND, listModels, streamChat } from "../lib/mlx.ts";
import { replyMetrics } from "../lib/metrics.ts";
import { createSseParser } from "../lib/sse.ts";
import type { ChatMessage } from "../lib/types.ts";
import { check, messagesOf, type Case, type Language } from "./check.ts";
import { CUT, FAILED, type Reply, type Timing } from "./report.ts";

// The chat answers with some randomness, so one try says little. The seeds are fixed
// so that a second run on the same versions can be compared with the first.
export const SEEDS = [1, 2, 3];

/** The longest reply allowed is 1,024 tokens. This is far more than it takes, and still ends. */
const TIMEOUT_MS = 180_000;

type Answer = { text: string; cut: boolean; runtime: string; timing: Timing };

/** One reply. It throws if the server does not finish it: half an answer is not scored. */
export async function ask(model: string, messages: ChatMessage[], changes: Parameters<typeof streamChat>[3]): Promise<Answer> {
  const sentAt = performance.now();
  const response = await streamChat(model, messages, AbortSignal.timeout(TIMEOUT_MS), changes);
  if (!response.ok || !response.body) throw new Error(`the server answered ${response.status}: ${await response.text()}`);

  const parse = createSseParser();
  let text = "";
  let firstTextAt: number | null = null;
  let endedAt: number | null = null;
  let cut = false;
  let usage = { completionTokens: null as number | null, promptTokens: null as number | null, cachedTokens: null as number | null, runtime: "" };
  for await (const piece of response.body.pipeThrough(new TextDecoderStream())) {
    for (const event of parse(piece)) {
      if (event.type === "text") {
        firstTextAt ??= performance.now();
        text += event.text;
      } else if (event.type === "finish") {
        endedAt = performance.now();
        cut = event.reason === "length";
      } else {
        usage = event;
      }
    }
  }
  if (endedAt === null) throw new Error("the server cut the reply off");

  const { firstTextMs, totalMs, tokens, tokensPerSecond } = replyMetrics({
    sentAt, firstTextAt, endedAt, completionTokens: usage.completionTokens,
  });
  return {
    text, cut, runtime: usage.runtime,
    timing: {
      firstTextMs: firstTextMs === null ? null : Math.round(firstTextMs),
      totalMs: Math.round(totalMs),
      tokens,
      tokensPerSecond: tokensPerSecond === null ? null : Math.round(tokensPerSecond * 10) / 10,
      promptTokens: usage.promptTokens,
      cachedTokens: usage.cachedTokens,
    },
  };
}

/** Every case with every seed. A request that fails is saved as such, unless the server is gone. */
export async function runCases(
  model: string,
  cases: { language: Language; item: Case }[],
  log: (line: string) => void,
): Promise<{ replies: Reply[]; runtime: string }> {
  // The first request loads the model. It is not a case, so its time is not in any score.
  await ask(model, [{ role: "user", content: "Say hi." }], {});

  const replies: Reply[] = [];
  let runtime = "";
  for (const { language, item } of cases) {
    const verdicts: string[] = [];
    for (const seed of SEEDS) {
      const base = { language, id: item.id, task: item.task, seed };
      try {
        const answer = await ask(model, messagesOf(item), { seed });
        const problems = [...check(item, language, answer.text), ...(answer.cut ? [CUT] : [])];
        runtime = answer.runtime;
        replies.push({ ...base, reply: answer.text, problems, timing: answer.timing });
        verdicts.push(problems.length === 0 ? "ok" : `FAIL (${problems.join("; ")})`);
      } catch (error) {
        if (!(await listModels())) {
          throw new Error(`The model server stopped at ${language} ${item.id}. Nothing was saved. Start it with ${SERVE_COMMAND}`, { cause: error });
        }
        const problem = `${FAILED}${error instanceof Error ? error.message : String(error)}`;
        replies.push({ ...base, reply: "", problems: [problem], timing: null });
        verdicts.push(`FAIL (${problem})`);
      }
    }
    log(`${language.padEnd(6)}${item.id.padEnd(22)}${verdicts.join("  ")}`);
  }
  return { replies, runtime };
}
