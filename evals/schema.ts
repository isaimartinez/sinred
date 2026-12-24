// Says what is wrong with a file of cases, before any model runs.
// Usage: npm run eval:validate
import { readFileSync } from "node:fs";
import { LANGUAGES, SHARED_TASKS, TASKS, check, type Case, type Language, type Task } from "./check.ts";

type Rule = (value: unknown) => boolean;

const text: Rule = (value) => typeof value === "string" && value.trim() !== "";
const count: Rule = (value) => Number.isInteger(value) && Number(value) > 0;
const texts: Rule = (value) => Array.isArray(value) && value.every(text);
const scalar: Rule = (value) => value === null || ["string", "number", "boolean"].includes(typeof value);
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Replies are compared without accents or capitals, so a pattern that has them never matches. */
const patterns: Rule = (value) =>
  Array.isArray(value) &&
  value.every((pattern) => {
    if (typeof pattern !== "string" || pattern === "" || /\p{M}/u.test(pattern.normalize("NFD"))) return false;
    if (/\p{Lu}/u.test(pattern.replace(/\\./g, ""))) return false;
    try {
      new RegExp(pattern);
      return true;
    } catch {
      return false;
    }
  });

const messages: Rule = (value) =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((message, i) => isObject(message) && message.role === (i % 2 === 0 ? "user" : "assistant") && text(message.content)) &&
  value.length % 2 === 0;

const RULES: Record<keyof Case, Rule> = {
  id: (value) => typeof value === "string" && /^[a-z]+(-[a-z]+)+$/.test(value),
  task: (value) => TASKS.includes(value as Task),
  before: messages,
  ask: text,
  source: text,
  fields: (value) =>
    isObject(value) &&
    Object.keys(value).length > 0 &&
    Object.values(value).every((expected) => (Array.isArray(expected) ? expected.length > 0 && expected.every(scalar) : scalar(expected))),
  exact: (value) => texts(value) && (value as string[]).length > 0,
  minWords: count,
  maxWords: count,
  maxSentences: count,
  bullets: count,
  must: patterns,
  mustNot: patterns,
  numbers: texts,
  anyNumber: (value) => value === true,
  good: text,
  bad: text,
  rubric: text,
  notes: text,
};
const REQUIRED = ["id", "task", "ask", "good", "bad"] as const;
/** At least one of these, or the case would accept almost anything. */
const CHECKS = ["fields", "exact", "minWords", "maxWords", "maxSentences", "bullets", "must"] as const;

const isShared = (task: unknown) => (SHARED_TASKS as readonly unknown[]).includes(task);

/** Every problem in a file of cases. Empty if it is ready to use. */
export function caseProblems(data: unknown, language: Language): string[] {
  if (!Array.isArray(data)) return ["the file is not a list"];
  const seen = new Set<unknown>();
  return data.flatMap((item: unknown, i) => {
    if (!isObject(item)) return [`case ${i + 1}: not an object`];
    const problems: string[] = [];
    for (const key of REQUIRED) if (!(key in item)) problems.push(`${key} is missing`);
    for (const [key, value] of Object.entries(item)) {
      if (!Object.hasOwn(RULES, key)) problems.push(`${key} is not a known key`);
      else if (!RULES[key as keyof Case](value)) problems.push(`${key} is not valid`);
    }
    if (seen.has(item.id)) problems.push("the id is repeated");
    seen.add(item.id);
    if (!CHECKS.some((key) => key in item)) problems.push("it checks nothing");
    if (!isShared(item.task)) {
      if (language !== "es-MX") problems.push(`${String(item.task)} is only asked in es-MX`);
      for (const key of ["rubric", "notes"]) if (!(key in item)) problems.push(`${key} is missing`);
    }
    // Only a well-formed case can be tried with its own replies.
    if (problems.length === 0) {
      const valid = item as Case;
      const good = check(valid, language, valid.good);
      if (good.length > 0) problems.push(`the good reply fails: ${good.join("; ")}`);
      if (check(valid, language, valid.bad).length === 0) problems.push("the bad reply passes");
    }
    return problems.map((problem) => `${typeof item.id === "string" ? item.id : `case ${i + 1}`}: ${problem}`);
  });
}

if (import.meta.main) {
  for (const language of LANGUAGES) {
    const data: unknown = JSON.parse(readFileSync(new URL(`./cases/${language}.json`, import.meta.url), "utf8"));
    const problems = caseProblems(data, language);
    for (const problem of problems) console.error(`${language} ${problem}`);
    if (problems.length > 0) process.exitCode = 1;
    else console.log(`${language}: ${(data as Case[]).length} cases, all valid`);
  }
}
