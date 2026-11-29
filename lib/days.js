// Calendar helpers. Days are keyed in the writer's local time zone.

export function localDayKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function entryDayKey(entry) {
  return localDayKey(new Date(entry.date));
}

export function daysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

// Latest entry written on the given local day, or null.
export function findEntryForDay(entries, dayKey) {
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    if (entryDayKey(entries[i]) === dayKey) return entries[i];
  }
  return null;
}

// Consecutive days with an entry, ending today. A streak survives until the
// end of today, so it counts back from yesterday when today is still empty.
export function countStreak(entries, now = new Date()) {
  const keptDays = new Set(entries.map(entryDayKey));
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!keptDays.has(localDayKey(cursor))) cursor.setDate(cursor.getDate() - 1);

  let streak = 0;
  while (keptDays.has(localDayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function countKeptDays(entries) {
  return new Set(entries.map(entryDayKey)).size;
}

// Groups entries (in the order given) into months, newest month first:
// [{ year, monthIndex, entries }].
export function groupByMonth(entries) {
  const months = new Map();
  entries.forEach((entry) => {
    const date = new Date(entry.date);
    const key = date.getFullYear() * 12 + date.getMonth();
    if (!months.has(key)) months.set(key, { year: date.getFullYear(), monthIndex: date.getMonth(), entries: [] });
    months.get(key).entries.push(entry);
  });
  return [...months.entries()].sort((a, b) => b[0] - a[0]).map(([, month]) => month);
}

// Grid cells for a Monday-first month calendar: null for leading blanks,
// then { day, key } for each date.
export function monthCells(year, monthIndex) {
  const offset = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const cells = Array.from({ length: offset }, () => null);
  for (let day = 1; day <= daysInMonth(year, monthIndex); day += 1) {
    cells.push({ day, key: localDayKey(new Date(year, monthIndex, day)) });
  }
  return cells;
}
