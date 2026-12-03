# InfoDotNet

A web platform for running digital signage: upload media, build playlists, schedule them onto screens, and control every screen live from one admin page. This repository is the **cloud demo**, built to deploy on Vercel.

- **Admin:** `https://<your-app>.vercel.app` (password protected)
- **Player:** `https://<your-app>.vercel.app/#/player`. Open it on any TV, Samsung signage screen (URL Launcher), Android box, PC or phone. It shows a pairing code; enter that code in the admin page under **Screens → Add screen**.

Once a screen is paired, the admin can change its content and send remote commands (Identify, Full screen, Restart). Changes reach screens within a few seconds, and any number of screens can run at once.

## How it works

```
Browser (admin)  ─┐                      ┌─ Upstash Redis   workspace, pairing codes, heartbeats, commands
                  ├─► Vercel Functions ──┤
Screens (player) ─┘     (api/*.ts)       └─ Vercel Blob     uploaded images and videos
```

- The admin app saves edits to `/api/state` and polls `/api/sync` every 2.5 seconds.
- Each screen polls `/api/player` every 3.5 seconds. It sends its heartbeat and receives changes and remote commands. It keeps the last content it received, so it keeps playing through short network drops.
- Pairing: the player calls `/api/pair` for a 15-minute code. The admin creates the screen and claims the code with `/api/claim`. The player then receives a signed device token.
- **Full screen:** browsers only allow full screen after a tap or key press on the device itself. When the command arrives, the player tries it; if the browser refuses, the screen shows a "Tap anywhere to go full screen" prompt. Samsung URL Launcher and Chrome kiosk mode already run full screen.

## Run locally

```bash
npm install
npm run dev
```

Without cloud credentials, the API runs inside the dev server and keeps data in memory, so restarting the server resets it. Sign-in is off unless `ADMIN_PASSWORD` is set. See `.env.example`.

## Deploy to Vercel

1. Import this repository in Vercel. It detects Vite; keep the default settings.
2. In **Settings → Environment Variables**, add `ADMIN_PASSWORD`.
3. In **Storage**, create and connect **Upstash for Redis** (Marketplace) and a **Blob** store.
4. Redeploy. The admin page shows an orange banner if storage is still missing.

## Project layout

```
api/            Vercel Functions (one file per endpoint)
server/         shared server logic and the Redis/memory key-value layer
src/
  lib/          store (sync with the API), schedule rules, live channel, uploads, sample data
  ui/           InfoDotNet components, logo, toasts, icons
  components/   slide renderer, playlist player, stage frame
  pages/        Overview, Screens, Media, Playlists, Schedules, Player
  styles/       tokens.css (generated from design-system/tokens.json), adspace.css, app.css
public/         icons, manifest, sample ads (public/samples)
design-system/  the InfoDotNet design system: tokens, brand book, components
scripts/        icons.mjs: regenerates favicons and app icons (`npm run icons`)
```

## Demo limits

- One shared workspace with a single admin password; no user accounts.
- Changes take 2 to 4 seconds to reach screens, because screens poll.
- No power, volume or input control. That needs a native Samsung or Android wrapper.
- Upstash's free tier is fine for demos. Each open screen makes about 3 Redis calls every 3.5 seconds, so very long runs with many screens can exceed the free monthly quota.
