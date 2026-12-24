// Measures contrast with the colors the app really uses, the ones in globals.css.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const tokens = new Map(
  [...css.matchAll(/--([\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map(([, name, day, night]) => [name, { day, night }]),
);

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(front: string, back: string): number {
  const [light = 0, dark = 0] = [luminance(front), luminance(back)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

// 4.5 for text, 3 for control edges, graphics and focus (WCAG 2.x).
const PAIRS: [front: string, back: string, needs: number][] = [
  ["text", "background", 4.5],
  ["text", "surface", 4.5],
  ["text", "primary-soft", 4.5],
  ["text-muted", "background", 4.5],
  ["text-muted", "surface", 4.5],
  ["text-muted", "divider", 4.5],
  ["primary", "background", 4.5],
  ["primary", "surface", 4.5],
  ["primary", "primary-soft", 4.5],
  ["on-primary", "primary", 4.5],
  ["on-primary", "primary-pressed", 4.5],
  ["error", "error-soft", 4.5],
  ["border", "background", 3],
  ["border", "surface", 3],
  ["wait", "background", 3],
  ["wait", "surface", 3],
  ["write", "background", 3],
  ["write", "surface", 3],
  ["focus", "background", 3],
  ["focus", "surface", 3],
];

for (const theme of ["day", "night"] as const) {
  for (const [front, back, needs] of PAIRS) {
    test(`${theme}: ${front} on ${back}`, (t) => {
      const a = tokens.get(front)?.[theme];
      const b = tokens.get(back)?.[theme];
      assert.ok(a && b, "the color is missing from globals.css");
      const value = Math.floor(ratio(a, b) * 100) / 100;
      t.diagnostic(`${value}`);
      assert.ok(value >= needs, `${value} is less than ${needs}`);
    });
  }
}
