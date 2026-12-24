// Decides whether a reply passes its case. Pure and with no model in the middle:
// the same reply always gets the same verdict, and the verdict says why.
import { readFileSync } from "node:fs";
import type { ChatMessage } from "../lib/types.ts";

export const LANGUAGES = ["en", "es-MX"] as const;
export type Language = (typeof LANGUAGES)[number];

/** The first three are asked in both languages. The rest, only in Mexican Spanish. */
export const SHARED_TASKS = ["extract", "summarize", "rewrite"] as const;
export const TASKS = [...SHARED_TASKS, "register", "mexican", "translate", "honesty", "language"] as const;
export type Task = (typeof TASKS)[number];

type Value = string | number | boolean | null;

export type Case = {
  id: string;
  task: Task;
  /** What was said earlier in the conversation. The chat sends no system prompt, so there is none here. */
  before?: ChatMessage[];
  ask: string;
  /** The text the question is about, if there is one. */
  source?: string;
  /** Extract: the exact keys, each with its value or the list of values accepted. */
  fields?: Record<string, Value | Value[]>;
  /** Rewrite: the only replies accepted, accents and capitals included. */
  exact?: string[];
  minWords?: number;
  maxWords?: number;
  maxSentences?: number;
  bullets?: number;
  /** Regular expressions over the reply in lower case and without accents. */
  must?: string[];
  mustNot?: string[];
  /** Numbers accepted besides those in the source, such as 2 for 14:00. */
  numbers?: string[];
  /** For open questions: a good answer may bring its own dates and figures. */
  anyNumber?: boolean;
  /** One reply that has to pass and one that has to fail. The tests run them. */
  good: string;
  bad: string;
  /** What the judge and the human look at, because code cannot. */
  rubric?: string;
  notes?: string;
};

export function loadCases(language: Language): Case[] {
  return JSON.parse(readFileSync(new URL(`./cases/${language}.json`, import.meta.url), "utf8")) as Case[];
}

export const promptOf = ({ ask, source }: Case) => (source === undefined ? ask : `${ask}\n\n${source}`);

export const messagesOf = (item: Case): ChatMessage[] => [...(item.before ?? []), { role: "user", content: promptOf(item) }];

const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ").trim();

const withoutQuotes = (text: string) => text.trim().replace(/^["“'«]+|["”'»]+$/gu, "").trim();

/** Why the reply fails. Empty if it passes. */
export function check(item: Case, language: Language, reply: string): string[] {
  if (reply.trim() === "") return ["empty reply"];
  if (item.fields) return checkFields(item.fields, reply);
  if (item.exact) {
    return item.exact.includes(withoutQuotes(reply)) ? [] : ["not the expected sentence"];
  }
  return checkText(item, language, reply);
}

function checkFields(fields: NonNullable<Case["fields"]>, reply: string): string[] {
  // "JSON only" accepts a fence around it, because any program strips it in one line.
  const body = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(reply.trim())?.[1] ?? reply.trim();
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return ["not JSON only"];
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return ["not a JSON object"];
  const got = data as Record<string, unknown>;
  const problems = Object.entries(fields)
    .filter(([key, expected]) => !(Array.isArray(expected) ? expected : [expected]).some((value) => same(value, got[key])))
    .map(([key]) => `${key}: got ${JSON.stringify(got[key]) ?? "nothing"}`);
  const extra = Object.keys(got).filter((key) => !(key in fields));
  return extra.length > 0 ? [...problems, `extra keys: ${extra.join(", ")}`] : problems;
}

function same(expected: Value, got: unknown): boolean {
  if (expected === null || typeof expected === "boolean") return got === expected;
  // 48 and "48" are the same answer. "1,392.00" is not a number, and the case asked for one.
  if (typeof got !== "string" && typeof got !== "number") return false;
  return plain(String(got)) === plain(String(expected));
}

function checkText(item: Case, language: Language, reply: string): string[] {
  const problems: string[] = [];
  const text = plain(reply);
  const words = reply.trim().split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
  if (item.minWords !== undefined && words < item.minWords) problems.push(`${words} words, the minimum is ${item.minWords}`);
  if (item.maxWords !== undefined && words > item.maxWords) problems.push(`${words} words, the limit is ${item.maxWords}`);

  const sentences = reply.trim().split(/[.!?]+(?=\s|$)/).filter((part) => /\p{L}/u.test(part)).length;
  if (item.maxSentences !== undefined && sentences > item.maxSentences) {
    problems.push(`${sentences} sentences, the limit is ${item.maxSentences}`);
  }

  if (item.bullets !== undefined) {
    const lines = reply.trim().split("\n").filter((line) => line.trim() !== "");
    if (lines.length !== item.bullets || !lines.every((line) => line.startsWith("- "))) {
      problems.push(`not a list of exactly ${item.bullets}`);
    }
  }

  for (const pattern of item.must ?? []) if (!new RegExp(pattern).test(text)) problems.push(`missing: ${pattern}`);
  // "[tu nombre]" is a gap for the person to fill in, not a word of the message.
  const filled = text.replace(/\[[^\]]*\]/g, " ");
  for (const pattern of item.mustNot ?? []) if (new RegExp(pattern).test(filled)) problems.push(`should not say: ${pattern}`);

  const given = messagesOf(item).map(({ content }) => content).join("\n");
  const known = new Set([...numbersIn(given), ...(item.numbers ?? [])]);
  const invented = item.anyNumber ? [] : numbersIn(withoutListNumbers(reply)).filter((number) => !known.has(number));
  if (invented.length > 0) problems.push(`numbers that are not in the text: ${invented.join(", ")}`);

  // A tie is no evidence: "no" is a word in both, and it may be the only common one in a short reply.
  const other = language === "en" ? "es-MX" : "en";
  if (commonWords(text, other) > commonWords(text, language)) problems.push(`not in ${language}`);
  return problems;
}

/** The "1." that starts a line counts the items of a list. It is not a figure the reply claims. */
const withoutListNumbers = (text: string) => text.replace(/^[\s*_]*\d{1,2}[.)](?=[\s*_])/gm, "");

/** "9:00" and "9" are the same hour, and "1,392.00" the same amount as "1392". */
function numbersIn(text: string): string[] {
  return (text.match(/\d+(?:[.,:]\d+)*/g) ?? []).map((number) => number.replaceAll(",", "").replace(/[.:]0+$/, ""));
}

const COMMON = {
  en: /\b(the|is|are|was|were|will|be|to|of|and|in|on|your|you|because|with|for|it|has|there|no|from|by|at|off)\b/g,
  "es-MX": /\b(el|la|los|las|es|son|fue|se|de|del|y|en|tu|su|porque|con|para|por|un|una|que|no|al|esta|me|antes|si|sin|te|lo|le|mas|hay|como|tienes|puedes)\b/g,
};

const commonWords = (text: string, language: Language) => text.match(COMMON[language])?.length ?? 0;
