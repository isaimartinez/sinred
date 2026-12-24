import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFootprint } from "../lib/mac.ts";
import { assertLocalUrl, isOwnRequest, listModels } from "../lib/mlx.ts";

test("the model's URL can only be this machine", () => {
  for (const url of ["http://127.0.0.1:8080", "http://localhost:8080", "http://[::1]:8080"]) {
    assert.doesNotThrow(() => assertLocalUrl(url), url);
  }
  for (const url of [
    "https://api.example.com",
    "http://0.0.0.0:8080",
    "http://192.168.1.20:8080",
    "http://127.0.0.1.example.com:8080",
    "http://127.0.0.1@example.com",
    "file:///etc/hosts",
  ]) {
    assert.throws(() => assertLocalUrl(url), url);
  }
});

test("a URL elsewhere is reported as such, not as a server that is down", async () => {
  process.env.MLX_BASE_URL = "http://192.168.1.20:8080";
  try {
    await assert.rejects(listModels(), /must point to this machine/);
  } finally {
    delete process.env.MLX_BASE_URL;
  }
});

test("the API answers the app and nobody else", () => {
  const ask = (headers: Record<string, string>) => isOwnRequest(new Headers(headers));
  assert.equal(ask({ host: "127.0.0.1:4317", origin: "http://127.0.0.1:4317" }), true);
  assert.equal(ask({ host: "127.0.0.1:4317" }), true);
  assert.equal(ask({ host: "127.0.0.1:4317", origin: "https://example.com" }), false);
  assert.equal(ask({ host: "example.com:4317" }), false);
  assert.equal(ask({}), false);
});

test("reads the footprint and does not mix up current and peak", () => {
  const output = "2522 MB  21 MB  TOTAL\n    phys_footprint: 2522 MB\n    phys_footprint_peak: 3 GB\n";
  assert.equal(parseFootprint(output, "phys_footprint"), 2522 * 1024 ** 2);
  assert.equal(parseFootprint(output, "phys_footprint_peak"), 3 * 1024 ** 3);
  assert.equal(parseFootprint("nothing", "phys_footprint"), null);
});
