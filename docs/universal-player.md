# Universal player

Status: **implemented** (2 December 2026).

Goal: InfoDotNet's player runs on any TV or device that can open a web browser, from roughly 2016–2018 on.

## Supported browsers
- Modern bundle: Chrome/Chromium 64+, Safari 12+, Firefox 67+, Edge 79+. Code is transpiled to that level (no optional chaining and similar), with polyfills only for features the code uses.
- Legacy bundle, served automatically to browsers without ES modules from the same URL: Chrome 49+, Safari 10+, Firefox 52+, Samsung Internet 5+. Transpiled with Babel and core-js polyfills (`@vitejs/plugin-legacy`).
- Floor: CSS custom properties (Chrome 49 / Safari 10). In practice: Samsung Tizen 4 (2018) and newer, LG webOS 4 (Chromium 53) and newer, Android TV and Fire TV browsers and WebViews, Chromebox, Raspberry Pi, older PCs.

## What changed
- **Container units:** slides used CSS `cqw/cqh/cqmin` (Chrome 105+). Now `src/lib/cq.ts` measures each container (stage, zone, wall canvas) with ResizeObserver (or resize events plus polling on very old browsers) and sets `--cqw/--cqh/--cqmin`; the CSS uses `calc(var(--cqmin) * N)`. `min()`/`max()` sizes have plain fallbacks before them.
- **CSS lowering:** Lightning CSS rewrites `inset` and other newer syntax for the legacy targets; `color-mix()` was removed from player styles.
- **Full screen:** prefixed WebKit versions are supported (`src/lib/fullscreen.ts`).
- **Images:** sample ads have JPEG twins; browsers without WebP get the JPEG automatically (`mediaSrc` in `src/lib/caps.ts`).
- **Video:** uploading a non-MP4 video shows a hint that MP4 (H.264) plays everywhere.
- **Lite mode:** weak or old devices (2 or fewer CPU cores, 1 GB or less memory, Chromium below 80, or TV browsers) skip blurred backdrops and zooming crossfades.
- **Device check page:** `/#/check` reports whether the device can run InfoDotNet, reach the server, remember pairing, play offline, play MP4, show WebP and go full screen, plus browser, platform and screen size, with a plain verdict.
- **Device report:** each player sends its capabilities; the screen's sheet in the admin page shows, for example, "Device: Chromium 85 · Samsung Tizen 6.5 · 1920×1080 · lite mode", and says when offline playback isn't supported.

## Not covered
- Browsers older than about Chrome 49 or Safari 10 (no CSS variables), and the most basic "smart" TV browsers. The check page says so.
- Auto-start at power-on depends on the device (Samsung URL Launcher, kiosk mode, or a wrapper app).
- Tested by inspecting the built bundles and in a modern browser only; not yet on physical old TVs. Use `/#/check` on each device type.
