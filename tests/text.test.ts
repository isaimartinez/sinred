import assert from "node:assert/strict";
import { test } from "node:test";
import { toBlocks, toSpans } from "../lib/text.ts";

test("splits headings, paragraphs and code", () => {
  assert.deepEqual(toBlocks("### **One**\nhello\n\n---\n\n```ts\nconst a = 1;\n```\nend"), [
    { type: "heading", text: "One" },
    { type: "text", text: "hello" },
    { type: "code", text: "const a = 1;" },
    { type: "text", text: "end" },
  ]);
});

test("an unclosed code block is drawn while it arrives", () => {
  assert.deepEqual(toBlocks("```js\nlet x"), [{ type: "code", text: "let x" }]);
});

test("bold and inline code, and a lone asterisk stays", () => {
  assert.deepEqual(toSpans("a **b** `c` 2 * 3"), [
    { type: "plain", text: "a " },
    { type: "strong", text: "b" },
    { type: "plain", text: " " },
    { type: "code", text: "c" },
    { type: "plain", text: " 2 * 3" },
  ]);
});

test("italics are read, and a multiplication is not italics", () => {
  assert.deepEqual(toSpans("1. *No water tomorrow.*"), [
    { type: "plain", text: "1. " },
    { type: "em", text: "No water tomorrow." },
  ]);
  assert.deepEqual(toSpans("2 * 3 * 4"), [{ type: "plain", text: "2 * 3 * 4" }]);
});
