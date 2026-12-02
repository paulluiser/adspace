# Phase B — Offline resilience

Status: **implemented** (2 December 2026). Remote hardware control (volume, power, always-on full screen) is out of scope; it needs a device wrapper app (planned as Phase 3).

## Goal

A screen keeps playing no matter what happens to the network or our servers. It counts as disconnected only when the display is really off or an admin removes it.

## How it behaves today

| Situation | Today |
|---|---|
| Network drops while playing | Keeps playing: schedule and playlists are saved on the device; already-shown images are usually in browser memory |
| An image or video not loaded yet | Blank: media isn't downloaded ahead of time |
| Videos | Risky: they stream, so they can stall mid-play |
| Reload, reboot or crash while offline | Likely a blank page: the app isn't cached for offline start |
| Web-page slides | Blank offline: can't be fixed, only skipped |
| Admin view | Shows Offline after 12 s of silence, even if the screen is still playing |

## Plan

### 1. Offline player (core)
- Download first, then play: on new content, download every image and video for the screen's playlists (the next 24 h of its schedule) into Cache Storage. Switch only when everything is saved; keep playing the previous version until then.
- Service worker stores the player code, so a reboot or reload with no network still opens the player and resumes from saved content.
- Play media from device storage. Download videos whole; serve Range requests from the cache.
- Delete media no longer used; call `navigator.storage.persist()`.
- Offline web-page slides: skip them, or show a fallback slide.

### 2. Self-healing player
- Retry with increasing gaps while the network or server is down; resync the moment it's back.
- Never show a blank or error screen to the audience; hide the Offline badge by default.
- Watchdog: restart playback from saved content if it freezes.

### 3. Honest status in the admin page
- Online: checked in within 12 s (green).
- Not reporting ("Likely still playing saved content"): went silent without saying goodbye (amber).
- Offline: silent past a set limit, or the player closed properly (red).
- Display off: only on devices that can report it (Samsung Tizen app, Android wrapper), later.
- Catch-up report: on reconnect, the screen uploads what it played while silent (also basic proof of play).
- Remove screen while it's offline shows "Removal pending" and applies on reconnect.
- A browser cannot tell whether the monitor is powered off; true monitor-off detection needs the Samsung or Android wrapper.

## Effort (estimate)
- Offline player: 1–2 days
- Self-healing: half a day
- Status model, catch-up report, pending removal: half to 1 day
- Testing (airplane mode, offline reload, long outage, video, real TV): half a day

## Risks to verify on hardware
- Older Samsung URL Launcher firmware may limit service workers.
- iPhones and iPads can clear stored files after weeks of no use.
- Large videos need enough free storage on the device.

## Decisions taken
1. Offline badge on screens: **hidden** from the audience; the admin sees connection status instead.
2. "Not reporting" never turns into "Offline" by itself. Only a closed player (goodbye signal) or a removed screen is offline.
3. Web-page slides are **skipped** while a screen is offline.
4. Scope: **all three parts** built together.

## What was built
- `src/lib/offline.ts`: works out which files a screen needs, downloads them into Cache Storage, and removes ones it no longer needs.
- `src/lib/store.ts`: new content waits until its media is saved, then switches (after 3 failed tries it switches anyway). First-ever content shows immediately.
- `public/sw.js`: the app opens offline (network first, falling back to saved copies); media is served from the device, with Range support for videos.
- `src/pages/Player.tsx`: retries back off to 30 s while offline, a watchdog restarts frozen playback, a crash guard restarts the player, no offline badge, and an outage record that survives reloads and is reported on reconnect.
- `api/player.ts`: stores offline readiness and the last outage with each heartbeat.
- Admin: an amber "Not reporting" status, "Ready offline · all N files saved", the last outage summary, and a message when a screen is removed while offline.

## Verified locally
- Server stopped: the screen kept rotating ads, with no badge.
- Player reloaded while the server was down: it reopened and kept playing from saved content.
- Server restarted: the player reconnected on its own and reported the outage and slides played.
- A screen that went silent without closing showed "Not reporting", not "Offline".
