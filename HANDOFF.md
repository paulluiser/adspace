# InfoDotNet — Project handoff

Last updated: 6 December 2026 · Latest commit at writing: `159e78a`

This document is for any agent or developer continuing the project. Read it fully before changing code. The plan docs in `docs/` hold deeper detail for each phase.

---

## 1. What this is

**InfoDotNet** is a web-based digital signage platform: a lean alternative to Samsung MagicINFO. An admin uploads media, builds playlists and multi-zone layouts, schedules them onto groups of screens, and controls every screen live. Any device that can open a browser becomes a screen by opening the player link and entering a pairing code.

It's a **working demo deployed on Vercel**, not yet a production multi-customer product.

| | |
|---|---|
| Live site (admin) | https://adspace-rosy.vercel.app |
| Player link (any TV or device) | https://adspace-rosy.vercel.app/#/player |
| Device compatibility check | https://adspace-rosy.vercel.app/#/check |
| Repository | https://github.com/paulluiser/adspace (branch `main`; pushing to it deploys automatically) |
| Local folder | `/Users/paulluiser/Documents/MagicInfo/adspace` |
| Design system (published artifact) | https://claude.ai/artifact/FsQdA1Nbv5mz7PVYC6ny7Q (still titled "AdSpace"; not yet renamed) |
| Original feasibility research | `../MagicInfo-Feasibility-Report.md` (outside the repo) |

### Naming history (important)
Lumen → AdSpace → **InfoDotNet** (current). Only user-facing text was renamed. These **intentionally still say "adspace"**, and changing them unpairs every screen or breaks deploys: the repo name, the folder name, the Vercel URL, localStorage keys (`adspace.*`), Cache Storage names (`adspace-shell-v3`, `adspace-media-v1`), the IndexedDB name, file names (`src/ui/adspace.tsx`, `src/styles/adspace.css`), and the npm package name. Rename them only together with a migration plan.

---

## 2. Status at a glance

| Area | Status |
|---|---|
| Admin app (Overview, Screens, Media, Playlists, Layouts, Walls, Schedules) | ✅ Live |
| Pairing, live control, multiple screens at once | ✅ Live |
| Remote commands: Identify, Full screen / Exit, Restart | ✅ Live |
| Upload tray (progress, cancel, retry, errors) | ✅ Live |
| Per-screen playlist/layout override | ✅ Live |
| **Phase B**: offline playback and honest status | ✅ Live (`docs/phase-b-offline-resilience.md`) |
| **Phase C**: multi-zone layouts, free grid editor, adaptive zones, video walls | ✅ Live (`docs/phase-c-video-walls-and-layouts.md`) |
| **Universal player**: old TV browsers, `/#/check`, device report | ✅ Live (`docs/universal-player.md`) |
| Player auto-update after each deploy | ✅ Live |
| Pre-cropped video renditions for large walls | ❌ Not started (needs server-side transcoding) |
| **Phase 3**: device wrapper apps (volume, power, always-on full screen) | ❌ Not started (native Android/Tizen) |
| Production: accounts, multi-tenant, real database, instant push | ❌ Not started |

---

## 3. Architecture

```
Browser: admin (React)  ─┐                          ┌─ Upstash Redis  (one JSON workspace doc, pairing codes,
                         ├─► Vercel Functions ──────┤                   heartbeats, commands, version counter)
Browser: player (React) ─┘   api/*.ts (Node, ESM)   └─ Vercel Blob    (uploaded images and videos, public)
```

- **No traditional database.** The whole workspace (media, playlists, layouts, walls, groups, screens, schedules) is **one JSON document** in Redis under the key `state`, with a version counter under `ver`. The admin saves the whole document; screens fetch it when the version changes. This was a deliberate demo choice (the user asked for no database).
- **No WebSockets** (Vercel Functions can't hold connections). Everything is **polling**:
  - Admin: `GET /api/sync?v=<version>` every 2.5 s while the tab is visible. Returns heartbeats always, and the state only when changed.
  - Player: `POST /api/player` every 3.5 s, backing off to 30 s while offline. Sends a heartbeat; receives state (when changed), pending commands, the server time and the build id.
- **Local dev without cloud:** `server/kv.ts` falls back to process memory, and `api/upload-local.ts` / `api/file.ts` store uploads in memory. A Vite plugin in `vite.config.ts` (`devApi`) runs the same `api/*.ts` handlers inside the dev server.

### Redis keys (`server/core.ts`)
| Key | Contents |
|---|---|
| `state` | Workspace JSON (`State` in `src/lib/types.ts`) |
| `ver` | Integer version, incremented on every save |
| `pair:<CODE>` | Pairing record, 15-minute TTL; after a claim, `{screenId, token}` with a 120 s TTL |
| `hb` (hash) | screenId → latest heartbeat JSON (server timestamp `at`, `instances`, `left`, `lastOutage`, `caps`, `zones`, `wall`, …) |
| `cmd` (hash) | screenId → pending commands (max 5, expire after 60 s) |

### Auth and tokens
- `ADMIN_PASSWORD` (optional env var): admin requests send it in the `x-admin-key` header; the browser keeps it in localStorage (`adspace.adminKey`). **It's currently unset on the live site, so the admin page is open.**
- Device token = `screenId + "." + HMAC(secret, screenId)`, secret = `TOKEN_SECRET || ADMIN_PASSWORD || 'adspace-dev-secret'`. Stateless; no lookup needed.
- The player link and `/api/pair` are public by design: a code controls nothing until an admin claims it.

---

## 4. API reference (`api/`)

| Route | Method | Auth | Purpose |
|---|---|---|---|
| `/api/config` | GET | — | `{auth, storage: 'redis'\|'memory', blob, onVercel}` |
| `/api/sync?v=` | GET | admin | heartbeats, `now`, and state when the version changed |
| `/api/state` | POST | admin | replace the whole workspace `{state}` → `{version}` |
| `/api/reset` | POST | admin | restore sample data |
| `/api/pair` | POST | public | new 6-character code |
| `/api/pair?code=` | GET | public | `waiting` / `expired` / `paired` (+ token) |
| `/api/claim` | POST | admin | `{code, screenId}`: link a code to a screen the admin just created |
| `/api/player` | POST | device token | heartbeat in; state, commands, `now`, `build` out; `bye: true` = tab closing; `report` = outage summary |
| `/api/command` | POST | admin | `{screenId, type: identify\|reload\|fullscreen\|exit-fullscreen}` |
| `/api/screen-link?id=` | GET | admin | device token for "Copy player link" |
| `/api/upload` | POST | admin key in `clientPayload` | Vercel Blob client-upload token (direct browser → Blob) |
| `/api/upload-local`, `/api/file` | POST / GET | admin / — | dev-only in-memory uploads |

**Pairing flow:** the player calls `POST /api/pair` and polls `GET /api/pair?code=`. The admin creates the screen locally, **`flush()`es the state to the server first**, then calls `/api/claim`. The player receives the token, stores it in localStorage (`adspace.device`) and switches its URL to `#/player/<token>`.

---

## 5. Frontend map (`src/`)

### Routes (hash-based, `src/App.tsx`)
`#/` Overview · `#/screens[/<id>]` · `#/media` · `#/playlists[/<id>]` · `#/layouts[/<id>]` · `#/walls[/<id>]` · `#/schedules` · `#/player` (resume or pair) · `#/player/new` (force pairing) · `#/player/<token>` · `#/check`

### Key modules
| File | Role |
|---|---|
| `lib/types.ts` | Data model: `State`, `Media`, `Playlist`, `Layout`/`Zone`, `Wall`, `Group`, `Screen`, `Schedule`, `Heartbeat`, `PlaySource` |
| `lib/store.ts` | Client state: admin debounced save (400 ms) + polling; player sync with **download-before-switch** (`pending` state applies only once `prepare()` saves the media; first-ever content shows immediately; after 3 failed tries it switches anyway) |
| `lib/schedule.ts` | `resolveForScreen`: **wall > screen override > highest-priority active time slot > group default**. `playlistId` fields can hold a **playlist or layout id** (`contentById`). `wallOf()` |
| `lib/layouts.ts` | Presets, zone geometry, shape warnings, grid editing helpers (`occupancy`, `canPlace`, `removeTrack`), `adaptLayout` (adaptive zones) |
| `lib/actions.ts` | All mutations (media, playlists, layouts, walls, groups, schedules, screens), with cleanup of references on delete |
| `lib/live.ts` | Statuses (`online` <12 s / `stale` "Not reporting" / `offline` = player closed / `idle`), duplicate-device and hidden-tab warnings, readiness and outage summaries, commands, pairing calls |
| `lib/offline.ts` | Works out which files a screen needs (override, group default, schedules, layout zones, wall content), downloads them into Cache Storage, cleans up the rest |
| `lib/clock.ts` | Server-clock offset (best round-trip sample, saved for offline use) → `serverNow()`; used for wall sync |
| `lib/cq.ts` | Measures containers and sets `--cqw/--cqh/--cqmin` (replaces CSS container units for old browsers) |
| `lib/caps.ts` | Device capability detection, lite mode, WebP → JPEG fallback (`mediaSrc`) |
| `lib/fullscreen.ts` | Full screen including prefixed WebKit versions |
| `lib/upload.ts` | Blob client upload (progress, cancel) with plain-language errors; XHR fallback in dev |
| `lib/seed.ts` | Sample workspace + `upgradeState()` (runs on every load, client and server: adds `layouts`, `walls`, sample layouts and media sizes to older workspaces) |
| `components/PlaylistPlayer.tsx` | Playback engine: free-running timers, or **clock-synced** (`sync` prop) for walls |
| `components/LayoutPlayer.tsx` | Multi-zone grid; zones run independent players; clock and ticker zones; adaptive sizing |
| `components/WallCanvas.tsx` | `WallContent` (synced canvas) and `WallSlice` (one tile's slice, with bezel compensation) |
| `components/Slide.tsx` | Renders image/video/text/clock/web items; video drift correction when synced |
| `components/GridEditor.tsx` | Drag dividers, add zones in empty cells |
| `components/UploadTray.tsx` | App-wide upload queue (module store), progress, retry |
| `pages/Player.tsx` | Pairing, playback, heartbeat, commands, full screen prompt, watchdog, crash recovery, outage record (persisted), auto-reload on new build |
| `ui/adspace.tsx` | Design-system React components (Button, SegmentedControl, Switch, StatusPill, GroupedList/ListRow, TextField, Select, Sheet with focus trap and portal) |
| `ui/toast.tsx`, `ui/useFlip.ts`, `ui/Logo.tsx`, `ui/icons.tsx` | Toasts with Undo, FLIP list animation, logo, line icons |

### Styles
- `styles/tokens.css`: **generated** from `design-system/tokens.json` (Signal palette: Cobalt `#2B4BFF`, Sunbeam `#FFC93C`, Night `#111322`, Paper `#F7F6F2`; light and dark themes).
- `styles/adspace.css`: component classes, prefixed **`ds-`**. **Never use an `ads-` prefix**: ad blockers hide those classes. That bug shipped once.
- `styles/app.css`: layout, pages, motion tokens, slides (sized with `calc(var(--cqmin) * N)`, not `cqmin`).

---

## 6. Development

```bash
cd adspace
npm install
npm run dev        # http://localhost:5173 (5174 if taken); API runs in-process with memory storage
npm run build      # tsc + API load check + vite build (modern + legacy bundles)
npm run icons      # regenerate favicons/PWA icons from scripts/icons.mjs
```
`.claude/launch.json` in the parent folder (`MagicInfo/`) defines the preview server `adspace` (npm `--prefix adspace run dev`).

**Testing a screen locally:** open `/#/player/new` in a second tab, read the code, pair it in Screens → Add screen. Or use Screens → a screen → Open player. Local data resets when the dev server restarts.

### Hard-won rules (read before editing)
1. **Runtime imports reachable from `api/` need explicit `.js` extensions** (for example `import … from './layouts.js'`). Vite tolerates extensionless imports; Vercel's Node runtime doesn't, and **one such import took the whole live API down once**. `npm run build` runs `scripts/check-api.mjs`, which loads every route in plain Node to catch this. Don't skip it.
2. **Don't rename storage keys or cache names** (see Naming history).
3. **A long-open player runs old code.** Players compare the server's `VERCEL_GIT_COMMIT_SHA` with the baked-in `__BUILD__` and reload themselves. Locally there's no build id, so reload player tabs by hand after edits; hot reload doesn't reliably update a long-running player.
4. **Sheets render through a portal** to `document.body`, and page entry animations use `animation-fill-mode: backwards`. Otherwise a transform on an ancestor breaks `position: fixed`.
5. **Keep the player compatible with old browsers:** no CSS container units, `min()`/`max()` sizes need plain fallbacks first, avoid `:has()`, `color-mix()` and the `inset` shorthand in player styles (Lightning CSS lowers `inset` anyway), and use `lib/fullscreen.ts`.
6. **Changing `State`:** add a default in `upgradeState()` (`src/lib/seed.ts`) so stored workspaces keep working on both client and server.
7. **Polling cost:** each open screen makes about 3 Redis calls per 3.5 s. Upstash's free tier suits demos, not 24/7 fleets.

---

## 7. Deployment (Vercel)

- Project: imported from GitHub, Vite preset, default build settings (root `./`, `npm run build`, output `dist`). **A push to `main` deploys automatically.**
- **Environment variables** (Production and Preview):
  - `KV_REST_API_URL`, `KV_REST_API_TOKEN`: from the **Upstash for Redis** integration (custom prefix `KV`). `server/kv.ts` also accepts `UPSTASH_REDIS_REST_URL/TOKEN`.
  - `BLOB_READ_WRITE_TOKEN`: from the **Blob** store (`adspace-blob`, **Public** access, prefix `BLOB`, created with "Add a read-write token" ticked). The server also finds the token under any `*READ_WRITE_TOKEN` name.
  - `ADMIN_PASSWORD`: **not set** (recommended before sharing the link widely).
  - Optional: `TOKEN_SECRET`.
- Health check: `GET /api/config` should report `storage: "redis"` and `blob: true`. The admin shows an orange banner if either is missing.
- After changing env vars, **redeploy** with the build cache off.

---

## 8. Product behaviour worth knowing

- **Status model:** a screen goes **Not reporting** (amber) when silent for over 12 s without closing. It never auto-becomes Offline, by the user's rule: "disconnected only when the monitor is off or the admin disconnects". It's **Offline** only after a goodbye beacon (tab closed) or removal. It also warns about **duplicate devices** and **hidden tabs**.
- **Offline playback:** media is downloaded before switching; the service worker (`public/sw.js`) serves the app shell network-first and media cache-first, with Range support for video. Web-page slides are skipped while offline. There's no offline badge on screens. The admin sees "Ready offline · all N files saved" and "Last cut off … kept playing: N slides shown".
- **Video walls:** each tile renders the full canvas and shows only its slice. Slides, zones and tickers follow the shared server clock; video drift is corrected by seeking (>0.5 s) or by 95–105% playback rate. Locally measured: slide changes landed within 1–2 ms across tabs. **Not tested on physical screens.**
- **Full screen:** browsers need a user gesture, so a remote request shows a "Tap anywhere to go full screen" prompt (OK on a remote works). True remote control needs Phase 3.
- **Auto-start at power-on:** Samsung signage URL Launcher (built in, free, signage models only), Chrome kiosk mode, or an Android kiosk app or stick. Ordinary TV browsers can't auto-start. Recommend using the screen's **Copy player link** as the device's start URL, so it survives a wipe of the device's data.

---

## 9. Known limitations and caveats

- One shared workspace, one optional password; no accounts, roles or tenants.
- Changes take 2–4 s to reach screens (polling); last-write-wins between two admin tabs.
- Not tested on real TV hardware (Samsung URL Launcher, LG, old Tizen), physical video walls, or large video libraries. Use `/#/check` on each device type.
- Old-browser support was verified only by inspecting the built bundles. The floor is Chrome 49 / Safari 10 (CSS variables).
- Browsers can't control volume or power, or detect monitor power.
- Upload speed depends on the user's own upload bandwidth (17 MB took about 60 s in testing).
- The published design-system artifact still says "AdSpace".
- `tsconfig.tsbuildinfo` exists locally and is git-ignored.

---

## 10. Roadmap (next steps, in suggested order)

1. **Security before wider sharing:** set `ADMIN_PASSWORD` on Vercel and redeploy.
2. **Real-hardware validation:** run `/#/check` and pairing on Samsung signage (URL Launcher; older firmware may want a packaged `.wgt` wrapper, about half a day), an LG webOS TV, an Android TV stick and a Raspberry Pi. Then a 2×2 wall on identical screens with video.
3. **Phase 3, device wrappers** (about 1–2 weeks per platform): an Android TV wrapper first (WebView + HDMI-CEC power, volume, kiosk, auto-start), then a Samsung Tizen app (Samsung Product APIs; some features may need a partner certificate). The admin gains Volume / Mute / Screen on-off / Reboot buttons for capable devices.
4. **Pre-cropped wall video:** server-side transcoding (Mux, Cloudinary, or a worker with ffmpeg) to make per-tile renditions for big walls on weak hardware.
5. **Production version:** user accounts and organisations, a real database (Postgres or Supabase) replacing the single JSON document, instant push (Ably, Pusher or Supabase Realtime), proof-of-play reporting, audit log, and a self-hosted Docker edition (the MagicINFO on-premise market; its end of sale is 31 December 2026).

---

## 11. Decision log (why things are the way they are)

| Decision | Reason |
|---|---|
| Web app + browser player | Works on any device; feasibility research favoured it over native players |
| Vercel + Redis JSON doc + Blob, polling | The user deploys on Vercel and wanted no database for the demo; Vercel can't hold WebSockets |
| Apple-inspired UI, then the Signal palette | User requests; blue/yellow for long-distance legibility |
| `ds-` class prefix | `ads-` classes were hidden by ad blockers |
| Never auto-Offline | User rule: only monitor off or admin removal counts as disconnected |
| Hide the offline badge on screens | The audience shouldn't see connection problems |
| Skip web slides offline | They'd render blank |
| Layouts reuse the `playlistId` fields | Layouts work everywhere playlists do, without a data-model fork |
| Wall > override > schedule > default | A wall tile must show its slice no matter what |
| Explicit `.js` imports + API load check | Prevents a repeat of the live API outage |

---

## 12. Glossary

- **Group:** a set of screens sharing a schedule and default content.
- **Playlist:** an ordered loop of media items with durations.
- **Layout:** a grid of zones; each zone plays a playlist, a clock or a ticker.
- **Wall:** several screens acting as one canvas; each screen is a **tile**.
- **Override:** a screen-specific "always play X" setting.
- **Heartbeat:** a player's periodic status report.
- **Phase B / C / 3:** offline resilience (done) / layouts and walls (done) / native device wrappers (not started).
