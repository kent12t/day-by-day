import { countKeptDays, countStreak, entryDayKey, findEntryForDay, groupByMonth, localDayKey, monthCells } from "./lib/days.js";
import { hashString, mergeEntries, normalizeEntries } from "./lib/entries.js";
import { pickDailyPrompt, smartQuotes } from "./lib/prompts.js";
import {
  blobToDataUrl,
  compressImage,
  dataUrlToBlob,
  deletePhoto,
  getPhoto,
  isInlinePhoto,
  migrateInlinePhotos,
  putPhoto,
  requestPersistentStorage,
} from "./lib/photo-store.js";

const STORAGE_KEY = "dayByDay.entries.v1";
const PROMPT_ROTATION_KEY = "dayByDay.promptRotation.v1";

const state = {
  prompts: [],
  entries: loadEntries(),
  selectedPrompt: null,
  promptRotation: loadPromptRotation(),
  // Photo attached on today's page: { blob, url } or null.
  photo: null,
  editingToday: false,
  editingPhotoBlob: null,
  pendingDeleteId: "",
  saving: false,
};

// entry id -> object URL for photos read from IndexedDB
const photoUrls = new Map();

const todayPage = document.querySelector("#todayPage");
const dateNumber = document.querySelector("#dateNumber");
const dateWeekday = document.querySelector("#dateWeekday");
const dateMonth = document.querySelector("#dateMonth");
const streakText = document.querySelector("#streakText");
const promptText = document.querySelector("#promptText");
const followUpText = document.querySelector("#followUpText");
const newPromptBtn = document.querySelector("#newPromptBtn");
const composeArea = document.querySelector("#composeArea");
const journalText = document.querySelector("#journalText");
const photoInput = document.querySelector("#photoInput");
const photoLabelText = document.querySelector("#photoLabelText");
const photoFigure = document.querySelector("#photoFigure");
const photoPreview = document.querySelector("#photoPreview");
const removePhotoBtn = document.querySelector("#removePhotoBtn");
const saveEntryBtn = document.querySelector("#saveEntryBtn");
const keptArea = document.querySelector("#keptArea");
const keptBody = document.querySelector("#keptBody");
const editTodayBtn = document.querySelector("#editTodayBtn");

const archiveList = document.querySelector("#archiveList");
const exportDataBtn = document.querySelector("#exportDataBtn");
const importDataBtn = document.querySelector("#importDataBtn");
const importDataInput = document.querySelector("#importDataInput");
const toast = document.querySelector("#toast");
const confirmDialog = document.querySelector("#confirmDialog");
const confirmText = document.querySelector("#confirmText");
const cancelDeleteBtn = document.querySelector("#cancelDeleteBtn");
const confirmDeleteBtn = document.querySelector("#confirmDeleteBtn");

init();

async function init() {
  renderDate();
  bindEvents();
  renderAll();

  try {
    const res = await fetch("./prompts.v1.core.json");
    if (!res.ok) throw new Error(`Fetch failed with status ${res.status}`);
    state.prompts = await res.json();
  } catch (err) {
    console.error("Failed to load prompts:", err);
    state.prompts = [];
  }
  pickPrompt();

  await moveInlinePhotosToStore();
}

function bindEvents() {
  newPromptBtn.addEventListener("click", () => {
    state.promptRotation += 1;
    try {
      localStorage.setItem(PROMPT_ROTATION_KEY, String(state.promptRotation));
    } catch (err) {
      console.error("Failed to persist prompt rotation:", err);
    }
    pickPrompt(state.selectedPrompt?.id);
  });

  journalText.addEventListener("input", () => {
    syncSaveLabel();
    growAnswerInput();
  });

  photoInput.addEventListener("change", async () => {
    const file = photoInput.files?.[0];
    photoInput.value = "";
    if (!file) return;
    try {
      setComposePhoto(await compressImage(file));
    } catch (err) {
      console.error("Could not read photo:", err);
      showToast("That photo could not be opened. Try a JPEG or PNG.");
    }
  });

  removePhotoBtn.addEventListener("click", () => setComposePhoto(null));
  saveEntryBtn.addEventListener("click", saveEntry);
  editTodayBtn.addEventListener("click", startEditingToday);

  archiveList.addEventListener("click", (event) => {
    const deleteButton = event.target.closest("[data-delete-id]");
    if (deleteButton) {
      openDeleteConfirm(deleteButton.dataset.deleteId);
      return;
    }

    const dayLink = event.target.closest("a.day.is-kept");
    if (!dayLink) {
      const entry = event.target.closest(".entry");
      if (entry && !event.target.closest("a, summary")) entry.classList.toggle("open");
      return;
    }

    const target = document.querySelector(dayLink.getAttribute("href"));
    if (!target) return;
    event.preventDefault();
    const fold = target.closest("details");
    if (fold) fold.open = true;
    target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    target.classList.remove("flash");
    void target.offsetWidth;
    target.classList.add("flash");
  });

  cancelDeleteBtn.addEventListener("click", closeDeleteConfirm);
  confirmDeleteBtn.addEventListener("click", deleteSelectedPage);
  confirmDialog.addEventListener("close", () => {
    state.pendingDeleteId = "";
  });

  exportDataBtn.addEventListener("click", exportEntries);
  importDataBtn.addEventListener("click", () => importDataInput.click());
  importDataInput.addEventListener("change", importEntriesFromFile);

  // A page left open overnight should turn to the new day.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (dateNumber.dataset.day === todayKey()) return;
    renderDate();
    pickPrompt();
    renderAll();
  });
}

function renderAll() {
  renderToday();
  renderArchive();
  renderStreak();
}

/* Today's page */

function renderDate() {
  const now = new Date();
  dateNumber.textContent = String(now.getDate());
  dateNumber.dataset.day = localDayKey(now);
  dateWeekday.textContent = now.toLocaleDateString(undefined, { weekday: "long" });
  dateMonth.textContent = now.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  todayPage.dataset.sunday = String(now.getDay() === 0);
}

function renderToday() {
  const entry = findTodayEntry();
  const showKept = Boolean(entry) && !state.editingToday;

  composeArea.classList.toggle("hidden", showKept);
  keptArea.classList.toggle("hidden", !showKept);
  newPromptBtn.classList.toggle("hidden", Boolean(entry));

  const prompt = entry ? { text: entry.promptText, followUp: entry.followUp } : state.selectedPrompt;
  if (prompt) {
    promptText.textContent = smartQuotes(prompt.text);
    followUpText.textContent = prompt.followUp ? smartQuotes(prompt.followUp) : "";
  }

  if (showKept) {
    keptBody.replaceChildren(...renderAnswer(entry, "kept"));
  }

  syncSaveLabel();
  growAnswerInput();
}

function pickPrompt(skipId = "") {
  if (!findTodayEntry()) {
    state.selectedPrompt = pickDailyPrompt({
      prompts: state.prompts,
      entries: state.entries,
      dayKey: todayKey(),
      rotation: state.promptRotation,
      skipId,
    });

    if (!state.selectedPrompt) {
      promptText.textContent = "Today's question could not load. Write about anything that's on your mind.";
      followUpText.textContent = "";
    }
  }
  renderToday();
}

function syncSaveLabel() {
  if (state.editingToday) {
    saveEntryBtn.textContent = "Save changes";
    return;
  }
  const hasContent = journalText.value.trim() || state.photo;
  saveEntryBtn.textContent = hasContent ? "Keep this page" : "I wrote it on paper";
}

function growAnswerInput() {
  journalText.style.height = "auto";
  journalText.style.height = `${journalText.scrollHeight}px`;
}

function setComposePhoto(blob) {
  if (state.photo) URL.revokeObjectURL(state.photo.url);
  state.photo = blob ? { blob, url: URL.createObjectURL(blob) } : null;

  photoFigure.classList.toggle("hidden", !state.photo);
  photoPreview.src = state.photo ? state.photo.url : "";
  photoLabelText.textContent = state.photo ? "Change photo" : "Add a photo";
  syncSaveLabel();
}

async function startEditingToday() {
  const entry = findTodayEntry();
  if (!entry) return;

  state.editingToday = true;
  journalText.value = entry.text;
  state.editingPhotoBlob = entry.mode === "photo" ? await readEntryPhoto(entry) : null;
  setComposePhoto(state.editingPhotoBlob);
  renderToday();
  journalText.focus();
}

async function saveEntry() {
  if (state.saving) return;
  state.saving = true;
  saveEntryBtn.disabled = true;

  try {
    if (state.editingToday) {
      await saveTodayEdits();
    } else {
      await keepNewPage();
    }
  } finally {
    state.saving = false;
    saveEntryBtn.disabled = false;
  }
}

async function keepNewPage() {
  const prompt = state.selectedPrompt;
  if (!prompt) {
    showToast("Today's question hasn't loaded yet.");
    return;
  }

  const now = new Date();
  const text = journalText.value.trim();
  const entry = {
    id: `${now.toISOString()}-${Math.abs(hashString(prompt.id + state.entries.length))}`,
    date: now.toISOString(),
    topic: prompt.topic,
    topicPicker: prompt.topic,
    depth: prompt.depth,
    promptId: prompt.id,
    promptText: prompt.text,
    followUp: prompt.followUp || "",
    mode: state.photo ? "photo" : text ? "text" : "offline",
    text,
    photoDataUrl: "",
    updatedAt: now.toISOString(),
  };

  if (state.photo) entry.photoDataUrl = await storeEntryPhoto(entry.id, state.photo.blob);

  state.entries.push(entry);
  finishSave(entry.mode === "offline" ? "Page kept. Your paper notes count." : "Page kept.", true);
}

async function saveTodayEdits() {
  const entry = findTodayEntry();
  if (!entry) return;

  const text = journalText.value.trim();
  const blob = state.photo?.blob || null;

  if (blob !== state.editingPhotoBlob) {
    removeCachedPhotoUrl(entry.id);
    if (blob) {
      entry.photoDataUrl = await storeEntryPhoto(entry.id, blob);
    } else {
      entry.photoDataUrl = "";
      await deletePhoto(entry.id).catch((err) => console.error("Could not delete photo:", err));
    }
  }

  entry.text = text;
  entry.mode = blob ? "photo" : text ? "text" : "offline";
  entry.updatedAt = new Date().toISOString();
  finishSave("Changes saved.");
}

function finishSave(message, animate = false) {
  persistEntries();
  state.editingToday = false;
  state.editingPhotoBlob = null;
  journalText.value = "";
  setComposePhoto(null);

  const update = () => {
    renderAll();
    showToast(message);
  };

  if (!animate || prefersReducedMotion()) {
    update();
    return;
  }

  todayPage.classList.add("tearing");
  todayPage.addEventListener(
    "animationend",
    () => {
      todayPage.classList.remove("tearing");
      update();
      todayPage.classList.add("settling");
      todayPage.addEventListener("animationend", () => todayPage.classList.remove("settling"), { once: true });
    },
    { once: true }
  );
}

function renderAnswer(entry, context) {
  const nodes = [];
  const inArchive = context !== "kept";

  if (entry.text) {
    const answer = document.createElement("p");
    if (inArchive) answer.className = "entry-answer";
    answer.textContent = entry.text;
    nodes.push(answer);
  } else if (entry.mode !== "photo") {
    const paper = document.createElement("p");
    paper.className = inArchive ? "entry-answer on-paper" : "on-paper";
    paper.textContent = "Answered on paper.";
    nodes.push(paper);
  }

  if (entry.mode === "photo") nodes.push(renderPhoto(entry, inArchive));
  return nodes;
}

function renderPhoto(entry, inArchive) {
  const img = document.createElement("img");
  img.alt = "Photo kept with this page";
  img.loading = "lazy";
  if (inArchive) img.className = "entry-photo";

  const showMissing = () => {
    const missing = document.createElement("p");
    missing.className = inArchive ? "entry-answer on-paper" : "on-paper";
    missing.textContent = "This photo isn't saved on this device.";
    img.replaceWith(missing);
  };
  img.addEventListener("error", showMissing, { once: true });

  photoUrlFor(entry)
    .then((url) => {
      if (url) img.src = url;
      else showMissing();
    })
    .catch(showMissing);
  return img;
}

/* Streak */

function renderStreak() {
  const kept = countKeptDays(state.entries);
  const streak = countStreak(state.entries);
  if (!kept) {
    streakText.textContent = "";
  } else if (streak >= 2) {
    streakText.textContent = `${streak} days in a row`;
  } else {
    streakText.textContent = `${kept} ${kept === 1 ? "page" : "pages"} kept`;
  }
}

/* Archive */

function renderArchive() {
  const todayEntry = findTodayEntry();
  const past = state.entries.filter((entry) => entry !== todayEntry).reverse();

  if (!past.length) {
    const empty = document.createElement("p");
    empty.className = "archive-empty";
    empty.textContent = "Pages you keep will collect here, a month at a time.";
    archiveList.replaceChildren(empty);
    return;
  }

  const firstEntryByDay = new Map();
  state.entries.forEach((entry) => {
    const key = entryDayKey(entry);
    if (!firstEntryByDay.has(key)) firstEntryByDay.set(key, entry);
  });

  const months = groupByMonth(past).map((month, index) => renderMonth(month, firstEntryByDay, index === 0));
  archiveList.replaceChildren(...months);
}

function renderMonth({ year, monthIndex, entries }, firstEntryByDay, expanded) {
  const section = document.createElement("section");
  section.className = "month";

  const cells = monthCells(year, monthIndex);
  const header = document.createElement("div");
  header.className = "month-header";
  const name = document.createElement("h3");
  name.className = "month-name";
  name.textContent = new Date(year, monthIndex, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const count = document.createElement("p");
  count.className = "month-count";
  const daysKept = cells.filter((cell) => cell && firstEntryByDay.has(cell.key)).length;
  count.textContent = `${daysKept} of ${cells.filter(Boolean).length} days`;
  header.append(name, count);

  section.append(header, renderMonthGrid(cells, firstEntryByDay));

  if (expanded) {
    entries.forEach((entry) => section.append(renderEntry(entry)));
    return section;
  }

  // Older months stay folded so the archive reads as calendars first.
  const foldLabel = `Read ${entries.length} ${entries.length === 1 ? "page" : "pages"}`;
  const fold = document.createElement("details");
  fold.className = "month-fold";
  const summary = document.createElement("summary");
  summary.className = "text-btn";
  summary.textContent = foldLabel;
  fold.append(summary);
  entries.forEach((entry) => fold.append(renderEntry(entry)));
  fold.addEventListener("toggle", () => {
    summary.textContent = fold.open ? "Fold away" : foldLabel;
  });
  section.append(fold);
  return section;
}

function renderMonthGrid(cells, firstEntryByDay) {
  const grid = document.createElement("div");
  grid.className = "month-grid";
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "Days kept this month");

  [1, 2, 3, 4, 5, 6, 0].forEach((dayIndex) => {
    const label = document.createElement("span");
    label.className = "weekday";
    label.setAttribute("aria-hidden", "true");
    // 7 Jan 2024 was a Sunday.
    label.textContent = new Date(2024, 0, 7 + dayIndex).toLocaleDateString(undefined, { weekday: "narrow" });
    grid.append(label);
  });

  const today = todayKey();
  cells.forEach((cell) => {
    if (!cell) {
      grid.append(document.createElement("span"));
      return;
    }

    const entry = firstEntryByDay.get(cell.key);
    const node = document.createElement(entry ? "a" : "span");
    node.className = "day";
    node.textContent = String(cell.day);
    if (cell.key === today) node.classList.add("is-today");
    if (entry) {
      const label = new Date(entry.date).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
      node.classList.add("is-kept");
      node.href = cell.key === today ? "#todayPage" : `#${entryAnchor(entry)}`;
      node.setAttribute("aria-label", `${label}, kept`);
    } else {
      node.setAttribute("aria-hidden", "true");
    }
    grid.append(node);
  });

  return grid;
}

function renderEntry(entry) {
  const article = document.createElement("article");
  article.className = "entry";
  article.id = entryAnchor(entry);

  const date = new Date(entry.date);
  const dateCol = document.createElement("p");
  dateCol.className = `entry-date${date.getDay() === 0 ? " sunday" : ""}`;
  const day = document.createElement("span");
  day.className = "entry-day";
  day.textContent = String(date.getDate());
  const weekday = document.createElement("span");
  weekday.className = "entry-weekday";
  weekday.textContent = date.toLocaleDateString(undefined, { weekday: "short" });
  dateCol.append(day, weekday);

  const body = document.createElement("div");
  const question = document.createElement("h4");
  question.className = "entry-question";
  question.textContent = smartQuotes(entry.promptText);
  body.append(question, ...renderAnswer(entry, "archive"));

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "text-btn";
  deleteBtn.dataset.deleteId = entry.id;
  deleteBtn.textContent = "Delete";
  deleteBtn.setAttribute("aria-label", `Delete page from ${date.toLocaleDateString(undefined, { month: "long", day: "numeric" })}`);
  body.append(deleteBtn);

  article.append(dateCol, body);
  return article;
}

function entryAnchor(entry) {
  return `page-${Math.abs(hashString(entry.id))}`;
}

/* Delete */

function openDeleteConfirm(entryId) {
  const entry = state.entries.find((item) => item.id === entryId);
  if (!entry) return;

  const day = new Date(entry.date).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  state.pendingDeleteId = entryId;
  confirmText.textContent = `The page from ${day} will be removed for good.`;
  confirmDialog.showModal();
}

function closeDeleteConfirm() {
  confirmDialog.close();
}

function deleteSelectedPage() {
  const deleteId = state.pendingDeleteId;
  closeDeleteConfirm();
  if (!deleteId) return;

  state.entries = state.entries.filter((entry) => entry.id !== deleteId);
  persistEntries();
  removeCachedPhotoUrl(deleteId);
  deletePhoto(deleteId).catch((err) => console.error("Could not delete photo:", err));

  pickPrompt();
  renderAll();
  showToast("Page deleted.");
}

/* Backup */

async function exportEntries() {
  if (!state.entries.length) {
    showToast("No pages to back up yet.");
    return;
  }

  // Backups carry photos inline so they restore on any device.
  const entries = await Promise.all(
    state.entries.map(async (entry) => {
      if (entry.mode !== "photo" || isInlinePhoto(entry.photoDataUrl)) return entry;
      const blob = await getPhoto(entry.id).catch(() => null);
      return blob ? { ...entry, photoDataUrl: await blobToDataUrl(blob) } : entry;
    })
  );

  const payload = { app: "day-by-day", version: 1, exportedAt: new Date().toISOString(), entries };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `day-by-day-backup-${todayKey()}.json`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  showToast("Backup downloaded.");
}

async function importEntriesFromFile() {
  const file = importDataInput.files?.[0];
  importDataInput.value = "";
  if (!file) return;

  try {
    const imported = normalizeEntries(JSON.parse(await file.text()));
    if (!imported.length) {
      showToast("No pages found in that file.");
      return;
    }

    const { entries, added } = mergeEntries(state.entries, imported);
    state.entries = entries;
    imported.forEach((entry) => removeCachedPhotoUrl(entry.id));
    persistEntries();
    pickPrompt();
    renderAll();
    showToast(`Restored ${added} new ${added === 1 ? "page" : "pages"}.`);
    await moveInlinePhotosToStore();
  } catch (err) {
    console.error("Import failed:", err);
    showToast("That file isn't a Day by Day backup.");
  }
}

/* Photos */

// Returns "" when the photo was stored in IndexedDB, or an inline data URL
// to keep on the entry when IndexedDB is unavailable.
async function storeEntryPhoto(entryId, blob) {
  try {
    await putPhoto(entryId, blob);
    requestPersistentStorage();
    return "";
  } catch (err) {
    console.error("Photo store unavailable, keeping photo inline:", err);
    return blobToDataUrl(blob);
  }
}

async function readEntryPhoto(entry) {
  try {
    if (isInlinePhoto(entry.photoDataUrl)) return dataUrlToBlob(entry.photoDataUrl);
    return await getPhoto(entry.id);
  } catch (err) {
    console.error("Could not read photo:", err);
    return null;
  }
}

async function photoUrlFor(entry) {
  if (isInlinePhoto(entry.photoDataUrl)) return entry.photoDataUrl;
  if (photoUrls.has(entry.id)) return photoUrls.get(entry.id);
  const blob = await getPhoto(entry.id);
  if (!blob) return "";
  const url = URL.createObjectURL(blob);
  photoUrls.set(entry.id, url);
  return url;
}

function removeCachedPhotoUrl(entryId) {
  const url = photoUrls.get(entryId);
  if (url) URL.revokeObjectURL(url);
  photoUrls.delete(entryId);
}

// Older versions kept photos as data URLs inside localStorage, which fills its
// ~5 MB quota quickly. Move them to IndexedDB and drop the inline copy.
async function moveInlinePhotosToStore() {
  const inline = state.entries.filter((entry) => isInlinePhoto(entry.photoDataUrl));
  if (!inline.length) return;

  const migrated = new Set(await migrateInlinePhotos(inline));
  if (!migrated.size) return;

  state.entries.forEach((entry) => {
    if (migrated.has(entry.id)) entry.photoDataUrl = "";
  });
  persistEntries();
}

/* Storage */

function persistEntries() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.entries));
  } catch (err) {
    console.error("Failed to persist entries:", err);
    showToast("This browser's storage is full. Download a backup to keep your pages safe.");
  }
}

function loadEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeEntries(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

function loadPromptRotation() {
  try {
    return Number(localStorage.getItem(PROMPT_ROTATION_KEY) || 0);
  } catch {
    return 0;
  }
}

/* Helpers */

function todayKey() {
  return localDayKey(new Date());
}

function findTodayEntry() {
  return findEntryForDay(state.entries, todayKey());
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toast.classList.remove("visible");
  }, 2400);
}
