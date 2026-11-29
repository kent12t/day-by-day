# Day by Day

A page-a-day reflection journal. Each morning (or night) there is one question on today's page. Answer it in a few lines, attach a photo of your notebook, or simply mark that you wrote it on paper. Kept pages collect into a quiet archive, one month at a time.

Live site: [journal.pixelsmith.io](https://journal.pixelsmith.io)

## Philosophy

Most digital tools prioritize speed and capture. **Day by Day** is built for the opposite: the slow process of sitting with one question.

- **One question a day**: No topic pickers or settings. The day's question is chosen for you, and you can ask for a different one if it doesn't land.
- **Paper counts**: Many people journal by hand. Saving an empty page records that you showed up.
- **The archive is a calendar**: Kept days are circled in ink on a small month calendar, with your pages listed beneath.
- **Privacy as a default**: Local-only journaling works by default, and optional cloud sync is explicit opt-in.

## Technology & Design Decisions

- **Local-first**: Entries are persisted in `localStorage` for full offline use. Photos are downscaled before saving so they fit the browser's storage quota.
- **Minimal stack**: Vanilla JavaScript, CSS, and HTML. Vite handles the build.
- **Deterministic prompts**: The day's question comes from a hash of the local date, skipping prompts you've answered recently. New writers get gentler questions for their first week.
- **Light and dark**: The page follows the system color scheme.

## Local Development

If you wish to run the project locally or explore the code:

1. **Clone the repository**
2. **Install dependencies**:
   ```bash
   npm install
   ```
3. **Start the development server**:
   ```bash
   npm run dev
   ```
4. Open the local address provided by Vite (usually `http://localhost:5173`).

### Deployment
This project is configured for Cloudflare Pages (see `wrangler.toml`). To build and preview:
```bash
npm run build
npm run preview
```

### Optional Google auth for sync

Sync can be connected with Google OAuth using Cloudflare Pages Functions and KV sessions.

Required secrets (set in Cloudflare Pages project settings or `.dev.vars` for local):

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `OAUTH_STATE_SECRET`

Required vars are already scaffolded in `wrangler.toml` (callback path, cookie settings, and OAuth state TTL).

Google OAuth redirect URI:

- Production: `https://journal.pixelsmith.io/api/auth/google/callback`
- Local Pages dev: `http://localhost:8788/api/auth/google/callback`

Legacy sync-key connection remains available for recovery and migration.

## Privacy Note
By default, all journal entries and photos are stored in your browser's local storage as stringified JSON and data URLs. Clearing your browser data will remove your entries unless you exported a backup.

If you explicitly connect sync, entries are stored in Cloudflare D1 and photos are stored in Cloudflare R2 under your private sync vault. Sync never runs automatically until you tap **Sync now**.

### Backup and Restore
- Use **Download a backup** at the bottom of the page to export your entries as a JSON file.
- Use **Restore from backup** to merge entries from a prior backup.
- Imports are validated and merged by entry ID to avoid accidental duplication.

---

*This project is public for the sake of open source transparency but is not currently open for external contributions.*
