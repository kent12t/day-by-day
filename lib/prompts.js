import { hashString } from "./entries.js";

// "ethereal" prompts stay in the dataset for old entries but are not asked daily.
export const DAILY_DEPTHS = ["gentle", "deeper", "bold"];
export const STARTER_DEPTHS = ["gentle", "deeper"];
export const STARTER_ENTRY_COUNT = 7;
export const RECENT_PROMPT_WINDOW = 90;

// Chooses the day's question. Deterministic for a given day, rotation count
// and history, so reloading the page shows the same question.
export function pickDailyPrompt({ prompts, entries, dayKey, rotation = 0, skipId = "" }) {
  if (!Array.isArray(prompts) || !prompts.length) return null;

  const depths = entries.length < STARTER_ENTRY_COUNT ? STARTER_DEPTHS : DAILY_DEPTHS;
  const daily = prompts.filter((prompt) => depths.includes(prompt.depth));
  if (!daily.length) return null;

  const recentIds = new Set(entries.slice(-RECENT_PROMPT_WINDOW).map((entry) => entry.promptId));
  let pool = daily.filter((prompt) => !recentIds.has(prompt.id) && prompt.id !== skipId);
  if (!pool.length) pool = daily;

  const seed = hashString(`${dayKey}-${rotation}`);
  return pool[Math.abs(seed) % pool.length];
}

// The dataset uses straight quotes; print them as typographic ones.
export function smartQuotes(text) {
  return text
    .replace(/(^|[\s([])"/g, "$1“")
    .replace(/"/g, "”")
    .replace(/(^|[\s([])'/g, "$1‘")
    .replace(/'/g, "’");
}
