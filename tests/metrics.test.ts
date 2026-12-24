import assert from "node:assert/strict";
import { test } from "node:test";
import { formatBytes, formatMs, replyMetrics } from "../lib/metrics.ts";

test("the rate counts only what came after the first text", () => {
  const metrics = replyMetrics({ sentAt: 1000, firstTextAt: 1500, endedAt: 3500, completionTokens: 101 });
  assert.deepEqual(metrics, { firstTextMs: 500, totalMs: 2500, tokens: 101, tokensPerSecond: 50 });
});

test("without enough data there is no rate, and no made-up zero", () => {
  const base = { sentAt: 0, firstTextAt: 100, endedAt: 900 };
  assert.equal(replyMetrics({ ...base, completionTokens: null }).tokensPerSecond, null);
  assert.equal(replyMetrics({ ...base, completionTokens: 1 }).tokensPerSecond, null);
  assert.equal(replyMetrics({ ...base, endedAt: 100, completionTokens: 9 }).tokensPerSecond, null);
});

test("a reply stopped before its first text has no latency", () => {
  const metrics = replyMetrics({ sentAt: 0, firstTextAt: null, endedAt: 700, completionTokens: null });
  assert.equal(metrics.firstTextMs, null);
  assert.equal(metrics.totalMs, 700);
});

test("the formats", () => {
  assert.equal(formatMs(1234.4), "1,234 ms");
  assert.equal(formatBytes(32 * 1024 ** 3), "32 GB");
  assert.equal(formatBytes(2527 * 1024 ** 2), "2.47 GB");
  assert.equal(formatBytes(700 * 1024 ** 2), "700 MB");
});
