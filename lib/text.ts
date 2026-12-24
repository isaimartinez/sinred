// The model answers with some Markdown. This splits just enough of it to read well:
// code blocks, headings, bold, italics and inline code. Everything else stays as text.

export type Block = { type: "code" | "text" | "heading"; text: string };
export type Span = { type: "plain" | "strong" | "em" | "code"; text: string };

export function toBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  // Odd parts are inside ```. If the closing fence is missing, it is still being written.
  source.split("```").forEach((part, index) => {
    if (index % 2 === 1) {
      blocks.push({ type: "code", text: part.replace(/^[\w+-]*\n/, "").trimEnd() });
      return;
    }
    for (const paragraph of part.split(/\n{2,}/)) {
      const text = paragraph.trim();
      if (text === "" || /^-{3,}$/.test(text)) continue;
      const heading = /^#{1,6} +(.+)$/.exec(text.split("\n")[0] ?? "");
      if (heading?.[1]) {
        blocks.push({ type: "heading", text: heading[1].replaceAll("**", "") });
        const rest = text.split("\n").slice(1).join("\n").trim();
        if (rest) blocks.push({ type: "text", text: rest });
      } else {
        blocks.push({ type: "text", text });
      }
    }
  });
  return blocks;
}

export function toSpans(text: string): Span[] {
  return text
    .split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^\s*](?:[^*\n]*[^\s*])?\*)/)
    .filter((part) => part !== "")
    .map((part) => {
      if (/^\*\*.+\*\*$/.test(part)) return { type: "strong", text: part.slice(2, -2) };
      if (/^`.+`$/.test(part)) return { type: "code", text: part.slice(1, -1) };
      if (/^\*[^\s*].*\*$/.test(part)) return { type: "em", text: part.slice(1, -1) };
      return { type: "plain", text: part };
    });
}
