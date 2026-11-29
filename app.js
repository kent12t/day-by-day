const STORAGE_KEY = "dayByDay.entries.v1";
const PROMPT_ROTATION_KEY = "dayByDay.promptRotation.v1";
const SYNC_META_KEY = "dayByDay.sync.meta.v1";
const SYNC_DELETES_KEY = "dayByDay.sync.deletes.v1";
const API_BASE = "/api";

// Daily questions come from these depths; "ethereal" stays in the dataset for old entries.
const DAILY_DEPTHS = new Set(["gentle", "deeper", "bold"]);
const RECENT_PROMPT_WINDOW = 90;
const PHOTO_MAX_EDGE = 1600;

const TOPIC_LABELS = {
  self: "Self",
  relationships: "Relationships",
  work: "Work",
  body: "Body",
  gratitude: "Gratitude",
  dreams: "Dreams",
  creativity: "Creativity",
  nature: "Nature",
  spirit: "Spirit",
  legacy: "Legacy",
  wildcard: "Wildcard",
};

const DEPTHS = ["gentle", "deeper", "bold", "ethereal"];

const state = {
  prompts: [],
  entries: loadEntries(),
  selectedPrompt: null,
  photoDataUrl: "",
  promptRotation: loadPromptRotation(),
  editingToday: false,
  pendingDeleteId: "",
  pendingDeletes: loadPendingDeletes(),
  sync: loadSyncMeta(),
};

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
const connectSyncBtn = document.querySelector("#connectSyncBtn");
const connectSyncKeyBtn = document.querySelector("#connectSyncKeyBtn");
const signOutSyncBtn = document.querySelector("#signOutSyncBtn");
const syncNowBtn = document.querySelector("#syncNowBtn");
const syncStatus = document.querySelector("#syncStatus");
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

  await refreshAuthSession();
  renderSyncStatus();
  handleAuthNotice();
}

function bindEvents() {
  newPromptBtn.addEventListener("click", () => {
    state.promptRotation += 1;
    try {
      localStorage.setItem(PROMPT_ROTATION_KEY, String(state.promptRotation));
    } catch (err) {
      console.error("Failed to persist prompt rotation:", err);
    }
    pickPrompt();
  });

  journalText.addEventListener("input", () => {
    syncSaveLabel();
    growAnswerInput();
  });

  photoInput.addEventListener("change", async () => {
    const file = photoInput.files?.[0];
    if (!file) return;
    try {
      state.photoDataUrl = await shrinkImage(file);
    } catch (err) {
      console.error("Could not read photo:", err);
      showToast("That photo could not be opened.");
      return;
    }
    renderPhotoPreview();
  });

  removePhotoBtn.addEventListener("click", () => {
    state.photoDataUrl = "";
    photoInput.value = "";
    renderPhotoPreview();
  });

  saveEntryBtn.addEventListener("click", saveEntry);

  editTodayBtn.addEventListener("click", () => {
    const entry = findTodayEntry();
    if (!entry) return;
    state.editingToday = true;
    journalText.value = entry.text;
    state.photoDataUrl = entry.photoDataUrl || "";
    renderPhotoPreview();
    renderToday();
    journalText.focus();
  });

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
  connectSyncBtn.addEventListener("click", connectSyncWithGoogle);
  connectSyncKeyBtn.addEventListener("click", connectSyncWithKey);
  signOutSyncBtn.addEventListener("click", signOutSync);
  syncNowBtn.addEventListener("click", syncNow);

  // A page left open overnight should turn to the new day.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (dateNumber.dataset.day === localDayKey(new Date())) return;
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

  if (entry) {
    promptText.textContent = smartQuotes(entry.promptText);
    followUpText.textContent = entry.followUp;
  } else if (state.selectedPrompt) {
    promptText.textContent = smartQuotes(state.selectedPrompt.text);
    followUpText.textContent = state.selectedPrompt.followUp || "";
  }

  newPromptBtn.classList.toggle("hidden", Boolean(entry));
  saveEntryBtn.textContent = state.editingToday ? "Save changes" : "Keep this page";

  if (showKept) {
    keptBody.innerHTML = "";
    keptBody.append(...renderAnswer(entry, "kept"));
  }

  syncSaveLabel();
  growAnswerInput();
}

function growAnswerInput() {
  journalText.style.height = "auto";
  journalText.style.height = `${journalText.scrollHeight}px`;
}

function syncSaveLabel() {
  if (state.editingToday) return;
  const hasContent = journalText.value.trim() || state.photoDataUrl;
  saveEntryBtn.textContent = hasContent ? "Keep this page" : "I wrote it on paper";
}

function renderPhotoPreview() {
  const hasPhoto = Boolean(state.photoDataUrl);
  photoFigure.classList.toggle("hidden", !hasPhoto);
  photoPreview.src = hasPhoto ? state.photoDataUrl : "";
  photoLabelText.textContent = hasPhoto ? "Change photo" : "Add a photo";
  syncSaveLabel();
}

function pickPrompt() {
  if (findTodayEntry()) {
    renderToday();
    return;
  }

  if (!state.prompts.length) {
    state.selectedPrompt = null;
    promptText.textContent = "Today's question could not load. Write about anything that's on your mind.";
    followUpText.textContent = "";
    return;
  }

  const recentPromptIds = new Set(
    state.entries
      .slice(-RECENT_PROMPT_WINDOW)
      .map((entry) => entry.promptId)
      .filter(Boolean)
  );

  // Start new writers on lighter questions; bold ones join after the first week.
  const depths = state.entries.length < 7 ? new Set(["gentle", "deeper"]) : DAILY_DEPTHS;
  const daily = state.prompts.filter((prompt) => depths.has(prompt.depth));
  let pool = daily.filter((prompt) => !recentPromptIds.has(prompt.id) && prompt.id !== state.selectedPrompt?.id);
  if (!pool.length) pool = daily;

  const seed = hashString(`${localDayKey(new Date())}-${state.promptRotation}`);
  state.selectedPrompt = pool[Math.abs(seed) % pool.length];
  renderToday();
}

function saveEntry() {
  const todayEntry = findTodayEntry();
  const text = journalText.value.trim();
  const photoDataUrl = state.photoDataUrl;
  const mode = photoDataUrl ? "photo" : text ? "text" : "offline";
  const now = new Date();

  if (todayEntry && state.editingToday) {
    todayEntry.text = text;
    todayEntry.mode = mode;
    if (todayEntry.photoDataUrl !== photoDataUrl) {
      todayEntry.photoDataUrl = photoDataUrl;
      todayEntry.photoSynced = mode !== "photo";
    }
    todayEntry.updatedAt = now.toISOString();
    finishSave("Changes saved.");
    return;
  }

  const prompt = state.selectedPrompt;
  if (!prompt) {
    showToast("Today's question hasn't loaded yet.");
    return;
  }

  state.entries.push({
    id: `${now.toISOString()}-${Math.abs(hashString(prompt.id + state.entries.length))}`,
    date: now.toISOString(),
    topic: prompt.topic,
    topicPicker: prompt.topic,
    depth: prompt.depth,
    promptId: prompt.id,
    promptText: prompt.text,
    followUp: prompt.followUp || "",
    mode,
    text,
    photoDataUrl,
    photoSynced: mode !== "photo",
    updatedAt: now.toISOString(),
  });

  finishSave(mode === "offline" ? "Page kept. Your paper notes count." : "Page kept.", true);
}

function finishSave(message, animate = false) {
  persistEntries();
  state.editingToday = false;
  journalText.value = "";
  photoInput.value = "";
  state.photoDataUrl = "";
  renderPhotoPreview();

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

  if (entry.text) {
    const answer = document.createElement("p");
    answer.className = context === "kept" ? "" : "entry-answer";
    answer.textContent = entry.text;
    nodes.push(answer);
  } else if (!entry.photoDataUrl) {
    const paper = document.createElement("p");
    paper.className = context === "kept" ? "on-paper" : "entry-answer on-paper";
    paper.textContent = "Answered on paper.";
    nodes.push(paper);
  }

  if (entry.photoDataUrl) {
    const img = document.createElement("img");
    img.src = entry.photoDataUrl;
    img.alt = "Photo kept with this page";
    img.loading = "lazy";
    if (context !== "kept") img.className = "entry-photo";
    nodes.push(img);
  }

  return nodes;
}

/* Streak */

function renderStreak() {
  const keptDays = new Set(state.entries.map((entry) => localDayKey(new Date(entry.date))));
  if (!keptDays.size) {
    streakText.textContent = "";
    return;
  }

  const cursor = new Date();
  if (!keptDays.has(localDayKey(cursor))) cursor.setDate(cursor.getDate() - 1);

  let streak = 0;
  while (keptDays.has(localDayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  if (streak >= 2) {
    streakText.textContent = `${streak} days in a row`;
  } else {
    streakText.textContent = `${keptDays.size} ${keptDays.size === 1 ? "page" : "pages"} kept`;
  }
}

/* Archive */

function renderArchive() {
  archiveList.innerHTML = "";
  const todayEntry = findTodayEntry();
  const past = state.entries.filter((entry) => entry !== todayEntry).reverse();

  if (!past.length) {
    const empty = document.createElement("p");
    empty.className = "archive-empty";
    empty.textContent = "Pages you keep will collect here, a month at a time.";
    archiveList.append(empty);
    return;
  }

  const months = new Map();
  past.forEach((entry) => {
    const date = new Date(entry.date);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    if (!months.has(key)) months.set(key, []);
    months.get(key).push(entry);
  });

  const allByDay = new Map();
  state.entries.forEach((entry) => {
    const key = localDayKey(new Date(entry.date));
    if (!allByDay.has(key)) allByDay.set(key, entry);
  });

  [...months.entries()].forEach(([key, entries], index) => {
    const [year, month] = key.split("-").map(Number);
    archiveList.append(renderMonth(year, month - 1, entries, allByDay, index === 0));
  });
}

function renderMonth(year, monthIndex, entries, allByDay, expanded) {
  const section = document.createElement("section");
  section.className = "month";

  const first = new Date(year, monthIndex, 1);
  const header = document.createElement("div");
  header.className = "month-header";
  const name = document.createElement("h3");
  name.className = "month-name";
  name.textContent = first.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const count = document.createElement("p");
  count.className = "month-count";
  const daysKept = new Set(entries.map((entry) => localDayKey(new Date(entry.date)))).size;
  count.textContent = `${daysKept} of ${daysInMonth(year, monthIndex)} days`;
  header.append(name, count);

  section.append(header, renderMonthGrid(year, monthIndex, allByDay));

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

function renderMonthGrid(year, monthIndex, allByDay) {
  const grid = document.createElement("div");
  grid.className = "month-grid";
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", "Days kept this month");

  const mondayFirst = [1, 2, 3, 4, 5, 6, 0];
  mondayFirst.forEach((dayIndex) => {
    const label = document.createElement("span");
    label.className = "weekday";
    label.setAttribute("aria-hidden", "true");
    label.textContent = new Date(2024, 0, 7 + dayIndex).toLocaleDateString(undefined, { weekday: "narrow" });
    grid.append(label);
  });

  const offset = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  for (let i = 0; i < offset; i += 1) {
    grid.append(document.createElement("span"));
  }

  const todayKey = localDayKey(new Date());
  for (let day = 1; day <= daysInMonth(year, monthIndex); day += 1) {
    const date = new Date(year, monthIndex, day);
    const key = localDayKey(date);
    const entry = allByDay.get(key);
    const cell = document.createElement(entry ? "a" : "span");
    cell.className = "day";
    cell.textContent = String(day);
    if (key === todayKey) cell.classList.add("is-today");
    if (entry) {
      cell.classList.add("is-kept");
      cell.href = key === todayKey ? "#todayPage" : `#${entryAnchor(entry)}`;
      cell.setAttribute("aria-label", `${date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, kept`);
    } else {
      cell.setAttribute("aria-hidden", "true");
    }
    grid.append(cell);
  }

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

  const day = new Date(entry.date).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  state.pendingDeleteId = entryId;
  confirmText.textContent = `The page from ${day} will be removed for good.`;
  confirmDialog.showModal();
}

function closeDeleteConfirm() {
  confirmDialog.close();
}

function deleteSelectedPage() {
  const deleteId = state.pendingDeleteId;
  if (!deleteId) {
    closeDeleteConfirm();
    return;
  }

  const deletedAt = new Date().toISOString();
  state.pendingDeletes = state.pendingDeletes.filter((item) => item.id !== deleteId);
  state.pendingDeletes.push({ id: deleteId, deletedAt });
  persistPendingDeletes();

  state.entries = state.entries.filter((entry) => entry.id !== deleteId);
  persistEntries();
  closeDeleteConfirm();

  pickPrompt();
  renderAll();
  showToast("Page deleted.");
}

/* Sync status */

function renderSyncStatus() {
  const isConnected = Boolean(state.sync?.connected);
  const isSyncing = Boolean(state.sync?.syncing);
  const provider = state.sync?.provider === "google" ? "Google" : "a sync key";
  const providerDetail = state.sync?.email ? ` (${state.sync.email})` : "";

  connectSyncBtn.classList.toggle("hidden", isConnected);
  connectSyncKeyBtn.classList.toggle("hidden", isConnected);
  connectSyncKeyBtn.disabled = isSyncing;
  signOutSyncBtn.classList.toggle("hidden", !isConnected || isSyncing);
  syncNowBtn.classList.toggle("hidden", !isConnected);
  syncNowBtn.disabled = isSyncing;
  syncNowBtn.textContent = isSyncing ? "Syncing…" : "Sync now";

  if (!isConnected) {
    syncStatus.textContent = "Saved in this browser only. Nothing leaves this device unless you turn on sync.";
    return;
  }

  if (state.sync.lastSyncedAt) {
    const stamp = new Date(state.sync.lastSyncedAt).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
    syncStatus.textContent = `Syncing with ${provider}${providerDetail}. Last synced ${stamp}.`;
    return;
  }

  syncStatus.textContent = `Connected to ${provider}${providerDetail}. Pages stay here until you tap Sync now.`;
}

/* Helpers */

function findTodayEntry() {
  const todayKey = localDayKey(new Date());
  for (let i = state.entries.length - 1; i >= 0; i -= 1) {
    if (localDayKey(new Date(state.entries[i].date)) === todayKey) return state.entries[i];
  }
  return null;
}

function smartQuotes(text) {
  return text
    .replace(/(^|[\s(\[])"/g, "$1\u201c")
    .replace(/"/g, "\u201d")
    .replace(/(^|[\s(\[])'/g, "$1\u2018")
    .replace(/'/g, "\u2019");
}

function localDayKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function daysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Phone photos are several MB; localStorage holds ~5 MB total, so shrink before keeping.
async function shrinkImage(file) {
  const original = await readFileAsDataUrl(file);
  try {
    const img = new Image();
    img.src = original;
    await img.decode();
    const scale = Math.min(1, PHOTO_MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    const shrunk = canvas.toDataURL("image/jpeg", 0.82);
    return shrunk.length < original.length ? shrunk : original;
  } catch (err) {
    console.error("Photo resize failed, keeping original:", err);
    return original;
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function hashString(value) {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toast.classList.remove("visible");
  }, 2200);
}

/* Backup */

function exportEntries() {
  if (!state.entries.length) {
    showToast("No pages to back up yet.");
    return;
  }

  const payload = {
    app: "day-by-day",
    version: 1,
    exportedAt: new Date().toISOString(),
    entries: state.entries,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const fileDate = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `day-by-day-backup-${fileDate}.json`;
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
    const text = await file.text();
    const parsed = JSON.parse(text);
    const importedEntries = normalizeImportedEntries(parsed);

    if (!importedEntries.length) {
      showToast("No pages found in that file.");
      return;
    }

    const mergedById = new Map();
    state.entries.forEach((entry) => mergedById.set(entry.id, entry));
    const sizeBefore = mergedById.size;
    importedEntries.forEach((entry) => mergedById.set(entry.id, entry));
    const addedCount = mergedById.size - sizeBefore;

    state.entries = [...mergedById.values()].sort((a, b) => a.date.localeCompare(b.date));
    persistEntries();
    pickPrompt();
    renderAll();

    showToast(`Restored ${addedCount} new ${addedCount === 1 ? "page" : "pages"}.`);
  } catch (err) {
    console.error("Import failed:", err);
    showToast("That file isn't a Day by Day backup.");
  }
}

/* Storage */

function persistEntries() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.entries));
  } catch (err) {
    console.error("Failed to persist entries:", err);
    showToast("Could not save locally.");
  }
}

function loadEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return normalizeImportedEntries(parsed);
  } catch {
    return [];
  }
}

function normalizeImportedEntries(input) {
  const source = Array.isArray(input) ? input : Array.isArray(input?.entries) ? input.entries : [];
  const normalized = source
    .map((entry) => normalizeEntry(entry))
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date));

  const deduped = new Map();
  normalized.forEach((entry) => {
    deduped.set(entry.id, entry);
  });

  return [...deduped.values()];
}

function normalizeEntry(entry) {
  if (!entry || typeof entry !== "object") return null;

  const promptId = typeof entry.promptId === "string" ? entry.promptId.trim() : "";
  const promptText = typeof entry.promptText === "string" ? entry.promptText.trim() : "";
  if (!promptId || !promptText) return null;

  const mode = ["offline", "text", "photo"].includes(entry.mode) ? entry.mode : "offline";
  const date = typeof entry.date === "string" && !Number.isNaN(Date.parse(entry.date)) ? entry.date : new Date().toISOString();
  const topic = Object.prototype.hasOwnProperty.call(TOPIC_LABELS, entry.topic) ? entry.topic : "self";
  const depth = DEPTHS.includes(entry.depth) ? entry.depth : "gentle";
  const text = typeof entry.text === "string" ? entry.text : "";
  const followUp = typeof entry.followUp === "string" ? entry.followUp : "";
  const photoDataUrl = typeof entry.photoDataUrl === "string" ? entry.photoDataUrl : "";
  const photoSynced =
    typeof entry.photoSynced === "boolean" ? entry.photoSynced : !(photoDataUrl && photoDataUrl.startsWith("data:"));
  const updatedAt =
    typeof entry.updatedAt === "string" && !Number.isNaN(Date.parse(entry.updatedAt)) ? entry.updatedAt : date;

  const idCandidate = typeof entry.id === "string" && entry.id.trim() ? entry.id.trim() : "";
  const fallbackId = `${date}-${Math.abs(hashString(`${promptId}-${promptText}-${text}-${photoDataUrl}`))}`;

  return {
    id: idCandidate || fallbackId,
    date,
    topic,
    topicPicker: Object.prototype.hasOwnProperty.call(TOPIC_LABELS, entry.topicPicker) ? entry.topicPicker : topic,
    depth,
    promptId,
    promptText,
    followUp,
    mode,
    text,
    photoDataUrl: mode === "photo" ? photoDataUrl : "",
    photoSynced: mode === "photo" ? photoSynced : true,
    updatedAt,
  };
}

/* Sync */

function connectSyncWithGoogle() {
  if (state.sync.connected) {
    showToast("Sync is already connected.");
    return;
  }

  window.location.href = `${API_BASE}/auth/google/start`;
}

async function connectSyncWithKey() {
  if (state.sync.connected) {
    showToast("Sync is already connected.");
    return;
  }

  const key = window.prompt("Enter your sync key to connect. Leave blank to create a new one.");
  if (key === null) return;

  try {
    if (key.trim()) {
      await joinSyncVault(key.trim());
    } else {
      await createSyncVault();
    }
    renderSyncStatus();
  } catch (err) {
    console.error("Sync connect failed:", err);
    showToast("Could not connect sync.");
  }
}

async function createSyncVault() {
  const res = await apiFetch(`${API_BASE}/sync/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });

  state.sync = {
    ...state.sync,
    connected: true,
    syncing: false,
    userId: res.userId,
    cursor: Number(res.cursor || 0),
    provider: "sync_key",
    email: "",
    lastSyncedAt: "",
    lastError: "",
  };
  persistSyncMeta();
  renderSyncStatus();

  window.prompt("Save this sync key in a safe place. You need it to reconnect on a new device.", res.syncKey);
  showToast("Sync vault created.");
}

async function joinSyncVault(syncKey) {
  const res = await apiFetch(`${API_BASE}/sync/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ syncKey }),
  });

  state.sync = {
    ...state.sync,
    connected: true,
    syncing: false,
    userId: res.userId,
    cursor: Number(res.cursor || 0),
    provider: "sync_key",
    email: "",
    lastError: "",
  };
  persistSyncMeta();
  renderSyncStatus();
  showToast("Sync connected.");
}

async function signOutSync() {
  try {
    await apiFetch(`${API_BASE}/auth/logout`, {
      method: "POST",
    });
  } catch (err) {
    console.error("Sign out failed:", err);
  }

  state.sync = {
    ...state.sync,
    connected: false,
    syncing: false,
    provider: "",
    email: "",
    userId: "",
    cursor: 0,
    lastError: "",
  };
  persistSyncMeta();
  renderSyncStatus();
  showToast("Signed out of sync.");
}

async function refreshAuthSession() {
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      credentials: "include",
    });

    if (!res.ok) {
      return;
    }

    const payload = await res.json();
    if (!payload?.authenticated) {
      return;
    }

    state.sync = {
      ...state.sync,
      connected: true,
      syncing: false,
      userId: typeof payload.userId === "string" ? payload.userId : state.sync.userId,
      cursor: Number(payload.cursor || state.sync.cursor || 0),
      provider: typeof payload.provider === "string" ? payload.provider : "",
      email: typeof payload.email === "string" ? payload.email : "",
      lastError: "",
    };
    persistSyncMeta();
  } catch {
    // Keep local-only mode when offline or unavailable.
  }
}

async function syncNow() {
  if (!state.sync.connected) {
    showToast("Connect sync first.");
    return;
  }

  state.sync.syncing = true;
  renderSyncStatus();

  try {
    await pushLocalChanges();
    let pulledCount = 0;
    do {
      pulledCount = await pullRemoteChanges();
    } while (pulledCount === 500);
    state.sync.lastSyncedAt = new Date().toISOString();
    state.sync.lastError = "";
    persistSyncMeta();
    persistEntries();
    pickPrompt();
    renderAll();
    showToast("Sync complete.");
  } catch (err) {
    console.error("Sync failed:", err);
    state.sync.lastError = err.message || "Sync failed";
    if (/sign in|session/i.test(state.sync.lastError)) {
      state.sync.connected = false;
      state.sync.userId = "";
      state.sync.provider = "";
      state.sync.email = "";
      state.sync.cursor = 0;
    }
    persistSyncMeta();
    showToast("Sync failed. Try again.");
  } finally {
    state.sync.syncing = false;
    renderSyncStatus();
  }
}

async function pushLocalChanges() {
  const entriesPayload = [];

  for (const entry of state.entries) {
    let uploadedPhotoKey = "";
    if (entry.mode === "photo" && !entry.photoSynced && entry.photoDataUrl?.startsWith("data:")) {
      uploadedPhotoKey = await uploadEntryPhoto(entry.id, entry.photoDataUrl);
      if (uploadedPhotoKey) {
        entry.photoSynced = true;
      }
    }
    entriesPayload.push(serializeEntryForCloud(entry, uploadedPhotoKey));
  }

  const res = await apiFetch(`${API_BASE}/sync/push`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      entries: entriesPayload,
      deletes: state.pendingDeletes,
    }),
  });

  state.pendingDeletes = [];
  persistPendingDeletes();
  state.sync.cursor = Number(res.cursor || state.sync.cursor || 0);
  persistSyncMeta();
}

function serializeEntryForCloud(entry, uploadedPhotoKey) {
  const hasRemotePhoto =
    Boolean(uploadedPhotoKey) ||
    Boolean(entry.photoSynced) ||
    (entry.mode === "photo" && Boolean(entry.photoDataUrl) && !entry.photoDataUrl.startsWith("data:"));

  return {
    id: entry.id,
    date: entry.date,
    topic: entry.topic,
    topicPicker: entry.topicPicker,
    depth: entry.depth,
    promptId: entry.promptId,
    promptText: entry.promptText,
    followUp: entry.followUp,
    mode: entry.mode,
    text: entry.text,
    updatedAt: entry.updatedAt || entry.date,
    hasPhoto: hasRemotePhoto,
    photoKey: uploadedPhotoKey || null,
  };
}

async function uploadEntryPhoto(entryId, photoDataUrl) {
  const res = await apiFetch(`${API_BASE}/photos/upload`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entryId, photoDataUrl }),
  });
  return typeof res.photoKey === "string" ? res.photoKey : "";
}

async function pullRemoteChanges() {
  const since = Number(state.sync.cursor || 0);
  const res = await apiFetch(`${API_BASE}/sync/pull?since=${since}`);
  const remoteChanges = Array.isArray(res.changes) ? res.changes : [];
  if (!remoteChanges.length) {
    state.sync.cursor = Number(res.cursor || since);
    persistSyncMeta();
    return 0;
  }

  const entryMap = new Map(state.entries.map((entry) => [entry.id, entry]));

  remoteChanges.forEach((change) => {
    if (change.op === "delete") {
      entryMap.delete(change.id);
      state.pendingDeletes = state.pendingDeletes.filter((item) => item.id !== change.id);
      return;
    }

    const normalized = normalizeCloudEntry(change.entry);
    if (!normalized) return;

    const local = entryMap.get(normalized.id);
    if (!local) {
      entryMap.set(normalized.id, normalized);
      return;
    }

    const localStamp = Date.parse(local.updatedAt || local.date);
    const remoteStamp = Date.parse(normalized.updatedAt || normalized.date);
    if (Number.isNaN(localStamp) || remoteStamp >= localStamp) {
      entryMap.set(normalized.id, normalized);
    }
  });

  state.entries = [...entryMap.values()].sort((a, b) => a.date.localeCompare(b.date));
  persistPendingDeletes();
  state.sync.cursor = Number(res.cursor || since);
  persistSyncMeta();
  return remoteChanges.length;
}

function normalizeCloudEntry(entry) {
  if (!entry || typeof entry !== "object") return null;

  return normalizeEntry({
    id: entry.id,
    date: entry.date,
    topic: entry.topic,
    topicPicker: entry.topicPicker,
    depth: entry.depth,
    promptId: entry.promptId,
    promptText: entry.promptText,
    followUp: entry.followUp,
    mode: entry.mode,
    text: entry.text,
    photoDataUrl:
      entry.mode === "photo" && entry.hasPhoto
        ? `${API_BASE}/photos/view?entryId=${encodeURIComponent(entry.id)}`
        : "",
    photoSynced: entry.mode === "photo" && entry.hasPhoto,
    updatedAt: entry.updatedAt,
  });
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    credentials: "include",
    ...options,
  });

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok || payload?.ok === false) {
    const message = payload?.error?.message || `Request failed (${res.status})`;
    throw new Error(message);
  }

  return payload;
}

function loadPromptRotation() {
  try {
    return Number(localStorage.getItem(PROMPT_ROTATION_KEY) || 0);
  } catch {
    return 0;
  }
}

function loadSyncMeta() {
  const defaults = {
    connected: false,
    syncing: false,
    userId: "",
    cursor: 0,
    provider: "",
    email: "",
    lastSyncedAt: "",
    lastError: "",
  };

  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      connected: Boolean(parsed.connected),
      syncing: false,
      userId: typeof parsed.userId === "string" ? parsed.userId : "",
      cursor: Number(parsed.cursor || 0),
      provider: typeof parsed.provider === "string" ? parsed.provider : "",
      email: typeof parsed.email === "string" ? parsed.email : "",
      lastSyncedAt: typeof parsed.lastSyncedAt === "string" ? parsed.lastSyncedAt : "",
      lastError: typeof parsed.lastError === "string" ? parsed.lastError : "",
    };
  } catch {
    return defaults;
  }
}

function persistSyncMeta() {
  try {
    localStorage.setItem(
      SYNC_META_KEY,
      JSON.stringify({
        connected: state.sync.connected,
        userId: state.sync.userId,
        cursor: state.sync.cursor,
        provider: state.sync.provider,
        email: state.sync.email,
        lastSyncedAt: state.sync.lastSyncedAt,
        lastError: state.sync.lastError,
      })
    );
  } catch (err) {
    console.error("Failed to persist sync meta:", err);
  }
}

function loadPendingDeletes() {
  try {
    const raw = localStorage.getItem(SYNC_DELETES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.id === "string" && typeof item.deletedAt === "string");
  } catch {
    return [];
  }
}

function persistPendingDeletes() {
  try {
    localStorage.setItem(SYNC_DELETES_KEY, JSON.stringify(state.pendingDeletes));
  } catch (err) {
    console.error("Failed to persist pending deletes:", err);
  }
}

function handleAuthNotice() {
  const requestUrl = new URL(window.location.href);
  const authState = requestUrl.searchParams.get("auth") || "";
  if (!authState) return;

  if (authState === "connected") {
    showToast("Google sync connected.");
  } else if (authState === "google_conflict") {
    showToast("This Google account is linked to a different sync vault.");
  } else if (authState.startsWith("google_")) {
    showToast("Google sign-in was not completed.");
  }

  requestUrl.searchParams.delete("auth");
  window.history.replaceState({}, "", requestUrl.toString());
}
