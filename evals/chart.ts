// Draws quality against speed: one point per model, named next to it.
// One ink and no color code, so it reads the same in day, night and print.

export type Point = { name: string; passed: number; total: number; tokensPerSecond: number };

const WIDTH = 760;
const HEIGHT = 420;
const PLOT = { left: 64, right: WIDTH - 24, top: 64, bottom: HEIGHT - 60 };

const steps = (from: number, to: number, by: number) => Array.from({ length: Math.floor((to - from) / by) + 1 }, (_, i) => from + i * by);
const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

const detail = ({ passed, total, tokensPerSecond }: Point) => `${passed} of ${total}, ${tokensPerSecond.toFixed(1)} tokens/s`;

type Box = { x: number; y: number; width: number; height: number };
type Mark = { point: Point; cx: number; cy: number };

const touches = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Each name goes to the first side of its point with nothing in the way: right, left, above or below. */
export function placeLabels(marks: Mark[]): (Mark & { box: Box })[] {
  const taken: Box[] = marks.map(({ cx, cy }) => ({ x: cx - 9, y: cy - 9, width: 18, height: 18 }));
  return marks.map((mark) => {
    const { cx, cy, point } = mark;
    // There is no browser to measure the text, so the width is a safe guess.
    const width = Math.ceil(Math.max(point.name.length, detail(point).length) * 8);
    const height = 38;
    const sides = [
      { x: cx + 14, y: cy - 19 },
      { x: cx - 14 - width, y: cy - 19 },
      { x: cx - width / 2, y: cy - 12 - height },
      { x: cx - width / 2, y: cy + 12 },
    ].map((corner) => ({ ...corner, width, height }));
    const inside = (box: Box) => box.x >= PLOT.left && box.x + box.width <= WIDTH && box.y >= 36 && box.y + box.height <= PLOT.bottom;
    const box = sides.find((side) => inside(side) && !taken.some((other) => touches(side, other))) ?? sides[0]!;
    taken.push(box);
    return { ...mark, box };
  });
}

export function chart(points: Point[]): string {
  const total = points[0]?.total ?? 0;
  // The scale starts at the ten below the lowest point, and the axis says so with its first number.
  const low = Math.max(0, Math.floor((Math.min(...points.map(({ passed }) => passed)) - 1) / 10) * 10);
  const fast = Math.ceil((Math.max(...points.map(({ tokensPerSecond }) => tokensPerSecond)) + 1) / 20) * 20;
  const x = (value: number) => Math.round(PLOT.left + (value / fast) * (PLOT.right - PLOT.left));
  const y = (value: number) => Math.round(PLOT.bottom - ((value - low) / (total - low)) * (PLOT.bottom - PLOT.top));

  const rows = steps(low, total, 10).map(
    (value) => `<path class="grid" d="M${PLOT.left} ${y(value)}H${PLOT.right}"/><text class="soft" x="${PLOT.left - 12}" y="${y(value) + 5}" text-anchor="end">${value}</text>`,
  );
  const columns = steps(0, fast, 20).map((value) => `<text class="soft" x="${x(value)}" y="${PLOT.bottom + 24}" text-anchor="middle">${value}</text>`);
  const marks = placeLabels(points.map((point) => ({ point, cx: x(point.tokensPerSecond), cy: y(point.passed) }))).map(
    ({ point, cx, cy, box }) => {
      // The text hugs its point: it ends next to it on the left, and is centered above and below.
      const at = box.x > cx ? `x="${box.x}"` : box.x + box.width < cx ? `x="${cx - 14}" text-anchor="end"` : `x="${cx}" text-anchor="middle"`;
      return `<circle cx="${cx}" cy="${cy}" r="6"/><text class="name" ${at} y="${box.y + 14}">${escape(point.name)}</text><text class="soft" ${at} y="${box.y + 32}">${detail(point)}</text>`;
    },
  );
  const summary = points.map(({ name, passed, tokensPerSecond }) => `${name}: ${passed} of ${total} at ${tokensPerSecond.toFixed(1)} tokens/s`).join(". ");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${escape(`Quality against speed. ${summary}.`)}">
<style>
svg{font:14px system-ui,sans-serif;background:#fff;fill:#111114}
.soft{fill:#5f5f69}.name{font-weight:600}.grid{stroke:#e3e3e8;fill:none}circle{stroke:#fff;stroke-width:2}
@media (prefers-color-scheme:dark){svg{background:#121215;fill:#f4f4f6}.soft{fill:#a6a6b0}.grid{stroke:#2e2e35}circle{stroke:#121215}}
</style>
<text class="name" x="${PLOT.left - 40}" y="28">Mexican Spanish cases passed, of ${total}</text>
${rows.join("\n")}
${columns.join("\n")}
<text class="soft" x="${PLOT.right}" y="${HEIGHT - 12}" text-anchor="end">Tokens per second, median</text>
${marks.join("\n")}
</svg>
`;
}
