import { describe, expect, it } from "vitest";
import { pickDailyPrompt, smartQuotes, STARTER_ENTRY_COUNT } from "../../lib/prompts.js";
import { loadPrompts } from "../../scripts/check-prompts.mjs";

const prompts = loadPrompts();
const entriesFor = (count) => Array.from({ length: count }, (_, i) => ({ promptId: `none-${i}` }));

describe("pickDailyPrompt", () => {
  it("is stable for the same day and changes with rotation", () => {
    const args = { prompts, entries: [], dayKey: "2026-11-29" };
    expect(pickDailyPrompt(args)).toBe(pickDailyPrompt(args));
    const ids = new Set([0, 1, 2, 3, 4].map((rotation) => pickDailyPrompt({ ...args, rotation }).id));
    expect(ids.size).toBeGreaterThan(1);
  });

  it("never asks ethereal questions, and no bold ones in the first week", () => {
    for (let day = 1; day <= 28; day += 1) {
      const dayKey = `2026-02-${String(day).padStart(2, "0")}`;
      expect(["gentle", "deeper"]).toContain(pickDailyPrompt({ prompts, entries: [], dayKey }).depth);
      const later = pickDailyPrompt({ prompts, entries: entriesFor(STARTER_ENTRY_COUNT), dayKey });
      expect(later.depth).not.toBe("ethereal");
    }
  });

  it("avoids recently answered prompts and the skipped one", () => {
    const small = prompts.filter((p) => p.depth === "gentle").slice(0, 3);
    const entries = [{ promptId: small[0].id }];
    for (let rotation = 0; rotation < 10; rotation += 1) {
      const pick = pickDailyPrompt({ prompts: small, entries, dayKey: "2026-11-29", rotation, skipId: small[1].id });
      expect(pick.id).toBe(small[2].id);
    }
  });

  it("falls back to the full pool when everything was answered recently", () => {
    const one = [prompts.find((p) => p.depth === "gentle")];
    expect(pickDailyPrompt({ prompts: one, entries: [{ promptId: one[0].id }], dayKey: "x" })).toBe(one[0]);
  });

  it("returns null without prompts", () => {
    expect(pickDailyPrompt({ prompts: [], entries: [], dayKey: "x" })).toBeNull();
  });
});

describe("smartQuotes", () => {
  it("curls double and single quotes", () => {
    expect(smartQuotes(`How do you handle the "mystery" of life? It's fine.`)).toBe(
      "How do you handle the “mystery” of life? It’s fine."
    );
  });
});
