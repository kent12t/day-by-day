# Day by Day - Agent Guide
This file gives coding agents a practical operating guide for this repository.
Follow it when planning, editing, testing, and validating changes.

## 1) Project Snapshot
- A page-a-day reflection journal: one question a day, answered on today's page, kept pages archived by month.
- Audience: people building a small daily reflection habit, often writing on paper, mostly on one phone, who care about privacy.
- Stack: vanilla JavaScript (ES modules), HTML, CSS, Vite, `vite-plugin-pwa`.
- Persistence: `localStorage` for entries, IndexedDB for photos. No backend, no accounts, no sync.
- Deployment: static site on Cloudflare Pages (`wrangler.toml` sets `dist/` only).

## 2) Source Map
- `index.html`: single-page shell: today's page, archive, backup footer, delete dialog.
- `app.js`: UI and side effects: today's page, archive rendering, events, backup/restore, photo handling, persistence.
- `lib/days.js`: pure calendar helpers (day keys, streaks, month grouping, month grid cells).
- `lib/entries.js`: entry shape, validation (`normalizeEntry`), backup merging (`mergeEntries`), `hashString`.
- `lib/prompts.js`: daily prompt choice (`pickDailyPrompt`) and `smartQuotes`.
- `lib/photo-store.js`: IndexedDB photo storage, image compression, inline-photo migration.
- `styles.css`: theme tokens, layout, the page-tear animation. `fonts.css`: self-hosted variable fonts.
- `public/prompts.v1.core.json`: prompt dataset. `public/*.png`, `day-icon.svg`: app icons.
- `scripts/check-prompts.mjs`: prompt dataset validator.
- `tests/unit/`: Vitest. `tests/e2e/`: Playwright smoke test.
- `vite.config.js`: dev server (port 3000) and PWA manifest/service worker.

## 3) Commands
- Install: `npm install`
- Dev server: `npm run dev` (port 3000)
- Build / preview: `npm run build`, `npm run preview`
- Lint: `npm run lint`, `npm run lint:fix`
- Prompt dataset check: `npm run check:prompts`
- Unit tests: `npm test`, `npm run test:watch`
- Single test file: `npm test -- tests/unit/days.test.js`
- Tests by name: `npm test -- -t "countStreak"`
- E2E smoke test: `npm run test:e2e` (builds, serves on 4193; set `PW_CHROMIUM_PATH` to reuse an installed Chromium)
- CI (`.github/workflows/ci.yml`) runs lint, prompt check, unit tests, build and e2e.

## 4) Manual Verification Checklist
When behavior changes, run `npm run dev` and verify:
- Today's page: question shows, "Ask me something else" rotates it, save works.
- Capture: empty save ("I wrote it on paper" -> offline), text, photo (compressed, stored in IndexedDB).
- Kept state: today's page shows the answer; Edit reopens and "Save changes" updates it (including removing a photo).
- Archive: month calendar circles kept days; tapping one scrolls to the entry; older months fold.
- Delete: tap/hover an entry, Delete opens the confirm dialog, confirm removes the entry and its photo.
- Backup: download includes photos inline; restore merges and moves photos into IndexedDB.
- Persistence: reload and confirm entries and photos still render.
- Offline: after one visit, reload with the network off (`npm run preview` build).
- Mobile (390px), light and dark color schemes, reduced motion (page-tear animation skipped).

## 5) Code Style
### JavaScript
- `const` by default; `let` only when reassignment is needed.
- Double quotes, semicolons, early returns for guards.
- Pure logic goes in `lib/` with unit tests; DOM and storage side effects stay in `app.js`.
- Keep event binding centralized in `bindEvents()`.

### Data shapes
- Entry fields: `id`, `date`, `topic`, `topicPicker`, `depth`, `promptId`, `promptText`, `followUp`, `mode` (`offline|text|photo`), `text`, `photoDataUrl`, `updatedAt`.
- `photoDataUrl` is `""` when the photo is in IndexedDB (keyed by entry id) and an inline data URL only as a fallback or inside backup files.
- Keep entries backward compatible with persisted data and old backups. If the shape changes incompatibly, version the storage key and migrate.

### Naming
- Constants `UPPER_SNAKE_CASE` (`STORAGE_KEY`), state fields `camelCase` (`selectedPrompt`), functions verb-first (`renderArchive`), DOM refs as nouns (`archiveList`).

### DOM/UI
- Build nodes with `document.createElement`; never put user text in `innerHTML`.
- Toggle state with classes (`hidden`, `open`, `tearing`).
- Preserve `aria-*`, `role` and labels when editing UI.

### Errors
- Wrap storage, IndexedDB and fetch calls in `try/catch`; log and fall back (empty prompt list, inline photo, safe defaults).
- Tell the user through toasts, not thrown errors.

### CSS
- Theme tokens live in `:root` with a `prefers-color-scheme: dark` override; use tokens, not raw colors.
- Ink blue (`--ink`) is reserved for the user's own writing and kept days; Sunday red (`--sunday`) for Sundays and destructive actions.
- Respect `prefers-reduced-motion`.

## 6) Architecture Constraints
- Privacy by construction: no accounts, backend, analytics or third-party requests. The e2e test asserts no external requests.
- The app must keep working fully offline once loaded.
- Core identity is a page-a-day calendar: one question, one page, quiet archive. Resist pickers, dashboards and decoration.
- Do not remove or reset existing storage keys (`dayByDay.entries.v1`, `dayByDay.promptRotation.v1`). Old `dayByDay.sync.*` keys from the retired sync feature are left untouched.
- Do not weaken the delete confirmation.
- If cross-device sync is ever added, it should be end-to-end encrypted (server stores ciphertext only) and opt-in.

## 7) Possible Next Steps
- Optional daily reminder (local notification) without a server.
- End-to-end encrypted backup to a user-chosen location.
- Prompt content review: tone of `bold` prompts, typos in the dataset.

## 8) Editor Rules
- No `.cursor/rules/`, `.cursorrules` or `.github/copilot-instructions.md` in this repo.

## 9) Agent Workflow
- Read `README.md` and the relevant files before editing; keep changes focused.
- Run `npm run lint`, `npm test` and `npm run build` after code changes; `npm run test:e2e` for UI changes.
- In final notes, report commands run and user-visible impact.
- Keep this file updated when commands, architecture or standards change.

## 10) OpenCode Subagents and Skills (`.opencode/`)

| Path | Purpose |
|---|---|
| `agents/cf-pages-deploy.md` | Static Cloudflare Pages hosting and `wrangler.toml` |
| `agents/privacy-guard.md` | Read-only privacy audit (PASS/WARN/FAIL) |
| `agents/code-reviewer.md` | Read-only code quality and security review |
| `skills/day-by-day-conventions/` | Code style, entry schema, verification checklist |
| `skills/git-release/` | Versioning, release notes, deploy verification |

- Invoke `@privacy-guard` after any change touching storage, network or user data.
- Invoke `@code-reviewer` before merging significant changes.
- Load `day-by-day-conventions` before editing `app.js`, `lib/`, `styles.css` or `index.html`.
