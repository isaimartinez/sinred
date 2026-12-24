// The runner against a fake mlx_lm.server on this machine. No model and no network.
import assert from "node:assert/strict";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import type { Case } from "../evals/check.ts";
import { CUT, FAILED, judgeAgain } from "../evals/report.ts";
import { ask, runCases } from "../evals/runner.ts";
import { streamChat } from "../lib/mlx.ts";

type Body = { seed?: number; messages: { role: string; content: string }[]; stream: boolean };

const text = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`;
const finish = (reason: string) => `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: reason }] })}\n\n`;
const usage = `data: ${JSON.stringify({
  system_fingerprint: "0.32.2-0.33.0-macOS", choices: [],
  usage: { prompt_tokens: 20, completion_tokens: 5, prompt_tokens_details: { cached_tokens: 12 } },
})}\n\ndata: [DONE]\n\n`;

/** Starts the fake, points the app at it, and takes it down at the end. */
async function withServer(
  reply: (response: ServerResponse, body: Body, close: () => void) => void | Promise<void>,
  use: (bodies: Body[]) => Promise<void>,
) {
  const bodies: Body[] = [];
  const server = createServer(async (request, response) => {
    if (request.url === "/v1/models") {
      response.end(JSON.stringify({ data: [{ id: "a/b" }] }));
      return;
    }
    let raw = "";
    for await (const piece of request) raw += piece;
    const body = JSON.parse(raw) as Body;
    bodies.push(body);
    await reply(response, body, close);
  });
  const close = () => {
    server.close();
    server.closeAllConnections();
  };
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  process.env.MLX_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    await use(bodies);
  } finally {
    delete process.env.MLX_BASE_URL;
    close();
  }
}

const item: Case = {
  id: "language-x", task: "language", ask: "Say it.", must: ["store"], good: "", bad: "",
  before: [{ role: "user", content: "Hi" }, { role: "assistant", content: "Hello" }],
};
const cases = [{ language: "en" as const, item }];
const good = text("The store ") + text("is open.") + finish("stop") + usage;
const isWarmUp = ({ messages }: Body) => messages[0]?.content === "Say hi.";

test("a reply comes with its times, its tokens and the versions", async () => {
  await withServer(
    async (response) => {
      await sleep(60);
      response.write(text("The store "));
      await sleep(60);
      response.end(text("is open.") + finish("stop") + usage);
    },
    async () => {
      const { text: reply, cut, runtime, timing } = await ask("a/b", [{ role: "user", content: "x" }], { seed: 1 });
      assert.equal(reply, "The store is open.");
      assert.equal(cut, false);
      assert.equal(runtime, "0.32.2-0.33.0-macOS");
      assert.ok(timing.firstTextMs !== null && timing.firstTextMs >= 55, `first text at ${timing.firstTextMs}`);
      // A slow machine can deliver the first piece late, so the gap between the two has no safe minimum.
      assert.ok(timing.totalMs >= 110 && timing.totalMs > timing.firstTextMs, `total ${timing.totalMs}`);
      assert.ok(timing.tokensPerSecond !== null && timing.tokensPerSecond > 0);
      assert.deepEqual([timing.tokens, timing.promptTokens, timing.cachedTokens], [5, 20, 12]);
    },
  );
});

test("each case is asked three times, with its earlier messages and a fixed seed", async () => {
  await withServer(
    (response) => void response.end(good),
    async (bodies) => {
      const { replies, runtime } = await runCases("a/b", cases, () => {});
      const [warmUp, ...asked] = bodies;
      assert.ok(warmUp && isWarmUp(warmUp), "the first request only loads the model");
      assert.deepEqual(asked.map(({ seed }) => seed), [1, 2, 3]);
      assert.deepEqual(asked[0]?.messages.map(({ content }) => content), ["Hi", "Hello", "Say it."]);
      assert.deepEqual(replies.map(({ problems }) => problems), [[], [], []]);
      assert.equal(runtime, "0.32.2-0.33.0-macOS");
    },
  );
});

test("the chat does not send a seed", async () => {
  await withServer(
    (response) => void response.end(good),
    async (bodies) => {
      await (await streamChat("a/b", [{ role: "user", content: "x" }], AbortSignal.timeout(5000))).text();
      assert.ok(bodies[0] && !("seed" in bodies[0]));
    },
  );
});

test("a reply that reaches the token limit does not pass, today or when it is judged again", async () => {
  await withServer(
    (response) => void response.end(text("The store is open.") + finish("length") + usage),
    async () => {
      const { replies } = await runCases("a/b", cases, () => {});
      assert.deepEqual(replies[0]?.problems, [CUT]);
      assert.ok(replies[0]);
      assert.deepEqual(judgeAgain(replies[0], item), [CUT]);
    },
  );
});

test("a request that fails is saved with its reason, and the run goes on", async () => {
  await withServer(
    (response, body) => {
      if (isWarmUp(body) || body.seed === 3) response.end(good);
      else if (body.seed === 1) response.writeHead(500).end("out of memory");
      else response.end(text("The store "));
    },
    async () => {
      const { replies } = await runCases("a/b", cases, () => {});
      assert.deepEqual(replies.map(({ problems }) => problems), [
        [`${FAILED}the server answered 500: out of memory`],
        [`${FAILED}the server cut the reply off`],
        [],
      ]);
      assert.equal(replies[0]?.timing, null);
      assert.ok(replies[0]);
      assert.deepEqual(judgeAgain(replies[0], item), replies[0].problems);
    },
  );
});

test("if the server goes away, the run stops and says how to start it", async () => {
  await withServer(
    (response, body, close) => {
      if (isWarmUp(body)) response.end(good);
      else close();
    },
    async () => {
      await assert.rejects(runCases("a/b", cases, () => {}), /Nothing was saved\. Start it with \.\/scripts\/serve\.sh/);
    },
  );
});
