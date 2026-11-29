// Entry shape, validation and merging. Pure functions: no DOM, no storage.

export const TOPICS = [
  "self",
  "relationships",
  "work",
  "body",
  "gratitude",
  "dreams",
  "creativity",
  "nature",
  "spirit",
  "legacy",
  "wildcard",
];

export const DEPTHS = ["gentle", "deeper", "bold", "ethereal"];
export const MODES = ["offline", "text", "photo"];

export function hashString(value) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

// Accepts a bare array or a backup file ({ entries: [...] }); drops invalid
// entries, sorts by date and keeps the last copy of any duplicated id.
export function normalizeEntries(input) {
  const source = Array.isArray(input) ? input : Array.isArray(input?.entries) ? input.entries : [];
  const byId = new Map();
  source
    .map((entry) => normalizeEntry(entry))
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((entry) => byId.set(entry.id, entry));
  return [...byId.values()];
}

export function normalizeEntry(entry) {
  if (!entry || typeof entry !== "object") return null;

  const promptId = typeof entry.promptId === "string" ? entry.promptId.trim() : "";
  const promptText = typeof entry.promptText === "string" ? entry.promptText.trim() : "";
  if (!promptId || !promptText) return null;

  const mode = MODES.includes(entry.mode) ? entry.mode : "offline";
  const date = isDateString(entry.date) ? entry.date : new Date().toISOString();
  const topic = TOPICS.includes(entry.topic) ? entry.topic : "self";
  const text = typeof entry.text === "string" ? entry.text : "";
  const photoDataUrl = mode === "photo" && typeof entry.photoDataUrl === "string" ? entry.photoDataUrl : "";
  const fallbackId = `${date}-${Math.abs(hashString(`${promptId}-${promptText}-${text}`))}`;

  return {
    id: typeof entry.id === "string" && entry.id.trim() ? entry.id.trim() : fallbackId,
    date,
    topic,
    topicPicker: TOPICS.includes(entry.topicPicker) ? entry.topicPicker : topic,
    depth: DEPTHS.includes(entry.depth) ? entry.depth : "gentle",
    promptId,
    promptText,
    followUp: typeof entry.followUp === "string" ? entry.followUp : "",
    mode,
    text,
    // Empty when the photo lives in IndexedDB; an inline data URL otherwise.
    photoDataUrl,
    updatedAt: isDateString(entry.updatedAt) ? entry.updatedAt : date,
  };
}

// For entries with the same id, the more recently updated copy wins; on a tie
// the imported one does.
export function mergeEntries(existing, imported) {
  const byId = new Map(existing.map((entry) => [entry.id, entry]));
  const sizeBefore = byId.size;
  imported.forEach((entry) => {
    const current = byId.get(entry.id);
    if (!current || Date.parse(entry.updatedAt) >= Date.parse(current.updatedAt)) byId.set(entry.id, entry);
  });
  return {
    entries: [...byId.values()].sort((a, b) => a.date.localeCompare(b.date)),
    added: byId.size - sizeBefore,
  };
}

function isDateString(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}
