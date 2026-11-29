---
name: day-by-day-conventions
description: Code style, architecture rules, and entry data shape for the day-by-day journaling app — vanilla JS, Vite, static PWA on Cloudflare Pages
license: MIT
compatibility: opencode
metadata:
  project: day-by-day
  audience: agents
  stack: vanilla-js-vite
---

## day-by-day Code Conventions

Load this skill before editing any file in the day-by-day repository.

---

### Stack overview

| Layer | Technology |
|-------|-----------|
| Frontend | Vanilla JavaScript (ES modules), HTML5, CSS3 |
| Build tool | Vite (port 3000 in dev) |
| Hosting | Cloudflare Pages |
| Storage | `localStorage` (entries) + IndexedDB (photos) |
| Offline | `vite-plugin-pwa` service worker, self-hosted fonts |
| Backend | None. No accounts, no sync |
| Tests | Vitest (`tests/unit`), Playwright (`tests/e2e`), ESLint |

---

### JavaScript style

- `const` by default; `let` only when reassignment is required.
- **Double quotes** for strings (matches existing `app.js`).
- Semicolons required.
- Prefer early returns for guard conditions over nested if blocks.
- Keep utility functions **pure** where practical (`clamp`, `truncate`, hashing).
- Side effects belong in dedicated UI and persistence functions, not utilities.
- No TypeScript — plain JavaScript throughout.

---

### Naming conventions

| Type | Convention | Example |
|------|-----------|---------|
| Constants | `UPPER_SNAKE_CASE` | `STORAGE_KEY`, `WORLD_WIDTH` |
| State fields | `camelCase` | `selectedTopic`, `pendingDeleteId` |
| Functions | `camelCase`, verb-first | `renderArchive`, `saveEntry` |
| DOM references | noun phrases | `historyList`, `zoomInBtn` |
| CSS variables | kebab-case with `--` prefix | `--color-star`, `--spacing-md` |

---

### `app.js` structure rules

- Group related constants near the top of the file.
- Keep event binding centralized inside `bindEvents()`.
- Do not create new files unless the complexity clearly justifies a split.
- Pure logic lives in `lib/` (`days.js`, `entries.js`, `prompts.js`, `photo-store.js`) with unit tests; DOM and side effects stay in `app.js`.
- Avoid circular dependencies.

---

### Entry data shape (stable contract)

```js
{
  id: "string",
  date: "ISO 8601",
  topic: "string",        // from the prompt, e.g. "gratitude"
  topicPicker: "string",  // legacy; equals topic for new entries
  depth: "gentle|deeper|bold|ethereal",
  promptId: "string",
  promptText: "string",
  followUp: "string",
  mode: "offline|text|photo",
  text: "string",
  photoDataUrl: "string", // "" when the photo is in IndexedDB; inline data URL only as fallback or in backups
  updatedAt: "ISO 8601"
}
```

**Backward compatibility rule**: Never remove or rename these fields. Add new fields additively. Version the `localStorage` key if shape changes incompatibly.

Storage keys: `dayByDay.entries.v1`, `dayByDay.promptRotation.v1`; photos in IndexedDB database `dayByDay.photos`.

---

### DOM / UI patterns

- Dynamic elements: `document.createElement()`.
- State toggling: add/remove CSS classes (`hidden`, `open`, `tearing`).
- Text updates: direct `.textContent` assignment; never use `.innerHTML` with user data.
- Preserve all `aria-*`, `role`, `tabindex` attributes when editing UI components.

---

### CSS conventions

- All theme values in `:root` CSS custom properties.
- Use existing tokens; no hardcoded color hex values in component rules.
- Keep responsive behavior — no desktop-only assumptions.
- Honor `@media (prefers-reduced-motion: reduce)` — all animations must have a static fallback.

---

### Error handling rules

- Wrap all `localStorage` reads/writes in `try/catch`.
- Wrap all `fetch` / network calls in `try/catch`.
- On error: log clearly to console, return a safe default, never throw to the UI.
- Surface user-facing errors through the toast notification system, not `alert()` or thrown exceptions.
- Prompt fetch failures must fall back to an empty array.

---

### Architecture constraints (non-negotiable)

1. **Privacy-first**: No journal content ever leaves the device without explicit user action.
2. **Offline-capable**: The app must work fully without a network connection.
3. **Free-tier only**: No paid services for development, CI/CD, hosting, or runtime.
4. **Deterministic prompts**: The day's question must be reproducible from the local date and rotation count.
5. **Delete safety**: Delete confirmation flow must not be weakened.
6. **Mobile first**: The single-column layout and touch interactions must work at 390px.
7. **No backend**: No accounts, servers or third-party requests.

---

### Build and verification

```bash
npm install          # install deps
npm run dev          # dev server on port 3000
npm run build        # production build → dist/
npm run preview      # preview production build
npm run lint         # ESLint
npm test             # Vitest unit tests
npm run test:e2e     # Playwright smoke test
```

After any code change: run `npm run lint`, `npm test` and `npm run build` and confirm zero errors before marking work done.

Manual verification checklist (run after behavior changes):
- Today's page: question, "Ask me something else", save, Edit.
- Capture modes: offline (empty save), text, photo.
- Archive: month calendar circles kept days, tap scrolls to entry, older months fold.
- Delete: reveal on entry tap/hover, confirm dialog, delete success.
- Persistence: reload page, entries still render.
- Empty state: archive hint text visible.
- Mobile: 390px width, file input, touch behavior.
- Offline: reload with network off after first visit.
- Reduced motion: app functional with animations disabled.
