import { describe, expect, it } from "vitest";
import { mergeEntries, normalizeEntries, normalizeEntry } from "../../lib/entries.js";

const base = {
  id: "a",
  date: "2026-11-01T20:00:00.000Z",
  topic: "work",
  depth: "deeper",
  promptId: "work-deeper-1",
  promptText: "What drained you today?",
  mode: "text",
  text: "Meetings.",
  updatedAt: "2026-11-01T20:00:00.000Z",
};

describe("normalizeEntry", () => {
  it("rejects entries without a prompt", () => {
    expect(normalizeEntry({ ...base, promptId: "" })).toBeNull();
    expect(normalizeEntry(null)).toBeNull();
  });

  it("fills safe defaults for unknown values", () => {
    const entry = normalizeEntry({ ...base, topic: "nope", depth: "nope", mode: "nope", date: "nope", updatedAt: 5 });
    expect(entry.topic).toBe("self");
    expect(entry.depth).toBe("gentle");
    expect(entry.mode).toBe("offline");
    expect(Date.parse(entry.date)).not.toBeNaN();
    expect(entry.updatedAt).toBe(entry.date);
  });

  it("only keeps photo data on photo entries and drops retired sync fields", () => {
    expect(normalizeEntry({ ...base, photoDataUrl: "data:image/png;base64,AA" }).photoDataUrl).toBe("");
    const photo = normalizeEntry({ ...base, mode: "photo", photoDataUrl: "data:image/png;base64,AA", photoSynced: true });
    expect(photo.photoDataUrl).toBe("data:image/png;base64,AA");
    expect(photo).not.toHaveProperty("photoSynced");
  });

  it("derives a stable id when missing", () => {
    const noId = { ...base };
    delete noId.id;
    expect(normalizeEntry(noId).id).toBe(normalizeEntry(noId).id);
  });
});

describe("normalizeEntries", () => {
  it("accepts a backup file, sorts by date and dedupes ids", () => {
    const later = { ...base, id: "b", date: "2026-11-02T20:00:00.000Z" };
    const result = normalizeEntries({ entries: [later, base, { ...base, text: "dupe" }, { bad: true }] });
    expect(result.map((e) => e.id)).toEqual(["a", "b"]);
    expect(result[0].text).toBe("dupe");
  });

  it("returns [] for anything else", () => {
    expect(normalizeEntries("nope")).toEqual([]);
  });
});

describe("mergeEntries", () => {
  it("adds new entries and reports how many", () => {
    const other = { ...base, id: "b", date: "2026-10-01T20:00:00.000Z" };
    const { entries, added } = mergeEntries([base], [other]);
    expect(added).toBe(1);
    expect(entries.map((e) => e.id)).toEqual(["b", "a"]);
  });

  it("keeps the more recently updated copy of the same entry", () => {
    const edited = { ...base, text: "Edited", updatedAt: "2026-11-03T08:00:00.000Z" };
    expect(mergeEntries([edited], [base]).entries[0].text).toBe("Edited");
    expect(mergeEntries([base], [edited]).entries[0].text).toBe("Edited");
  });
});
