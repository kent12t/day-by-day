import { describe, expect, it } from "vitest";
import { countKeptDays, countStreak, findEntryForDay, groupByMonth, localDayKey, monthCells } from "../../lib/days.js";

const at = (y, m, d, h = 21) => ({ id: `${y}-${m}-${d}-${h}`, date: new Date(y, m, d, h).toISOString() });

describe("localDayKey", () => {
  it("uses local calendar parts, zero padded", () => {
    expect(localDayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("countStreak", () => {
  const now = new Date(2026, 10, 29, 9);

  it("counts consecutive days ending today", () => {
    expect(countStreak([at(2026, 10, 27), at(2026, 10, 28), at(2026, 10, 29, 8)], now)).toBe(3);
  });

  it("keeps yesterday's streak alive while today is still empty", () => {
    expect(countStreak([at(2026, 10, 27), at(2026, 10, 28)], now)).toBe(2);
  });

  it("resets after a missed day", () => {
    expect(countStreak([at(2026, 10, 25), at(2026, 10, 27)], now)).toBe(0);
  });

  it("counts several entries on one day once", () => {
    expect(countStreak([at(2026, 10, 29, 7), at(2026, 10, 29, 8)], now)).toBe(1);
    expect(countKeptDays([at(2026, 10, 29, 7), at(2026, 10, 29, 8)])).toBe(1);
  });
});

describe("findEntryForDay", () => {
  it("returns the latest entry for that day", () => {
    const entries = [at(2026, 10, 29, 7), at(2026, 10, 29, 8), at(2026, 10, 28)];
    expect(findEntryForDay(entries.slice(0, 2), "2026-11-29").id).toBe("2026-10-29-8");
    expect(findEntryForDay(entries, "2026-11-01")).toBeNull();
  });
});

describe("groupByMonth", () => {
  it("groups newest month first and keeps entry order", () => {
    const months = groupByMonth([at(2026, 10, 3), at(2026, 9, 30), at(2026, 10, 1)]);
    expect(months.map((m) => [m.year, m.monthIndex])).toEqual([
      [2026, 10],
      [2026, 9],
    ]);
    expect(months[0].entries.map((e) => e.id)).toEqual(["2026-10-3-21", "2026-10-1-21"]);
  });
});

describe("monthCells", () => {
  it("starts weeks on Monday", () => {
    // 1 November 2026 is a Sunday: six blanks before it.
    const cells = monthCells(2026, 10);
    expect(cells.slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(cells[6]).toEqual({ day: 1, key: "2026-11-01" });
    expect(cells.filter(Boolean)).toHaveLength(30);
  });
});
