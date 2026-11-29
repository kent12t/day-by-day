# Day by Day

A page-a-day reflection journal. Each day there is one question on today's page. Answer it in a few lines, attach a photo of your notebook, or simply mark that you wrote it on paper. Kept pages collect into a quiet archive, one month at a time.

Live site: [journal.pixelsmith.io](https://journal.pixelsmith.io)

## Who it's for

People who want a small daily habit of reflection, often journal by hand, mostly use one phone, and care that what they write stays private. Nobody should need an account to try it.

## Philosophy

Most digital tools prioritize speed and capture. **Day by Day** is built for the opposite: the slow process of sitting with one question.

- **One question a day**: No topic pickers or settings. The day's question is chosen for you, and you can ask for a different one if it doesn't land.
- **Paper counts**: Saving an empty page records that you showed up and wrote somewhere else.
- **The archive is a calendar**: Kept days are circled in ink on a small month calendar, with your pages listed beneath.
- **Private by construction**: No accounts, no server, no analytics. The app makes no network requests beyond loading itself.

## How it works

- **Vanilla JavaScript, HTML and CSS**, built with Vite. No framework.
- **Local-first**: Entries live in `localStorage`; photos are downscaled and stored in IndexedDB.
- **Offline and installable**: A service worker precaches the whole app, including the prompt library and self-hosted fonts. Install it from the browser ("Add to Home Screen") and it works with no connection.
- **Deterministic prompts**: The day's question comes from a hash of the local date, skipping prompts you answered recently. New writers get gentler questions for their first week.
- **Static hosting** on Cloudflare Pages (`wrangler.toml` only sets the build output).

| Path | What it holds |
|---|---|
| `index.html`, `styles.css`, `fonts.css` | The single page and its styles |
| `app.js` | UI: today's page, archive, backup, photo handling |
| `lib/` | Pure logic (`days`, `entries`, `prompts`) and the IndexedDB photo store |
| `public/prompts.v1.core.json` | The prompt library (validated by `npm run check:prompts`) |
| `tests/unit`, `tests/e2e` | Vitest unit tests and a Playwright smoke test |

## Local development

```bash
npm install
npm run dev            # http://localhost:3000
npm run build && npm run preview
```

### Checks

```bash
npm run lint           # ESLint
npm run check:prompts  # validate the prompt dataset
npm test               # Vitest unit tests
npm test -- tests/unit/days.test.js   # one file
npm test -- -t "countStreak"          # tests matching a name
npm run test:e2e       # Playwright smoke test against the production build
```

The e2e test uses Playwright's bundled Chromium; set `PW_CHROMIUM_PATH` to use a browser that's already installed. CI (`.github/workflows/ci.yml`) runs all of the above on every push.

## Privacy and backups

Everything stays in your browser. Clearing site data removes your pages, so download a backup now and then.

- **Download a backup** (bottom of the page) saves a JSON file with every entry, photos included.
- **Restore from backup** merges a backup into this browser. Entries are matched by ID; when the same entry exists in both, the more recently edited copy wins.
- To move to a new phone, download a backup on the old one and restore it on the new one.

---

*This project is public for the sake of open source transparency but is not currently open for external contributions.*
