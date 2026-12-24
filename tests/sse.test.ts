import assert from "node:assert/strict";
import { test } from "node:test";
import { createSseParser } from "../lib/sse.ts";

// The shape of these lines was copied from a real mlx_lm.server 0.32.2 reply.
const text = (content: string) =>
  `data: {"object": "chat.completion.chunk", "choices": [{"index": 0, "finish_reason": null, "delta": {"role": "assistant", "content": "${content}"}}]}\n\n`;
const end = `data: {"choices": [{"index": 0, "finish_reason": "stop", "delta": {"role": "assistant"}}]}\n\n`;
const usage = `data: {"choices": [], "usage": {"prompt_tokens": 14, "completion_tokens": 11, "total_tokens": 25}}\n\n`;

test("reads text, the end and the token count, and ignores keepalives", () => {
  const parse = createSseParser();
  assert.deepEqual(parse(`: keepalive 13/14\n\n${text("Hello")}${end}${usage}data: [DONE]\n\n`), [
    { type: "text", text: "Hello" },
    { type: "finish", reason: "stop" },
    { type: "usage", completionTokens: 11, promptTokens: 14, cachedTokens: null, runtime: "" },
  ]);
});

test("a line cut at any point reads the same", () => {
  const stream = text("Hello, how are you?") + end;
  for (let cut = 0; cut <= stream.length; cut++) {
    const parse = createSseParser();
    const events = [...parse(stream.slice(0, cut)), ...parse(stream.slice(cut))];
    assert.equal(events.length, 2, `cut at ${cut}`);
  }
});
