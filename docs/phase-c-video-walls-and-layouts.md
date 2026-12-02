# Phase C — Video walls and multi-zone layouts

Status: **layouts, video walls, the free grid editor and adaptive zones implemented** (2 December 2026). Pre-cropped video renditions for large walls are not started (they need server-side video transcoding).

Two related gaps:

1. **Video walls:** several physical screens mounted together to act as one big screen (e.g. 2×2, 3×1).
2. **Multi-zone layouts:** one screen split into several areas (a bento grid), each playing its own content on its own timer, with areas that adapt to their content.

Both need a new concept the product doesn't have yet: a **canvas** that is bigger than, or divided differently from, a single screen.

---

## Part 1: Multi-zone layouts (bento grids)

### What the admin can do
- Create a **Layout**: a named grid such as "Lobby 3-zone" or "Café board". Start from presets (full screen, 2 columns, main + sidebar, L-shape, 2×2, header + 3, ticker strip) or a free grid editor.
- Each **zone** gets its own playlist with its own durations and transitions, so zones change independently. For example, a big hero ad rotates every 10 s, a sidebar menu every 15 s, and a clock or ticker never changes.
- Zone types: playlist (images, video, slides), clock or date, ticker or announcement strip, web page, and a static logo or brand panel.
- Assign a layout to a screen or a group, or schedule it like a playlist ("weekday mornings use Layout A").
- A live, to-scale preview of the whole layout in the editor, with each zone animating on its own timer.

### "Frames auto adjust based on content"
Three levels, from simplest to smartest:
1. **Fit modes per zone:** *fill* (crop to fill), *fit* (whole image, blurred backdrop, as today), or *stretch*. Already partly built.
2. **Aspect-aware grid:** the editor suggests zone shapes that match their content (portrait media gets a tall zone, wide banners a wide strip) and warns when content and zone shapes clash ("3 of 5 items are portrait; this zone is landscape").
3. **Adaptive layout (auto):** for a zone marked *auto*, the player measures the next item's aspect ratio and, between slides, smoothly resizes neighbouring zones within limits set by the admin (min and max sizes, which zones may flex). A portrait ad gets a taller column; a wide one gets a wider band. Off by default, because ads that move around can distract.

### How it works technically
- New data: `Layout { id, name, grid: { cols, rows, gap }, zones: [{ id, area: {x, y, w, h}, kind, playlistId?, fit, flex? }] }`. Screens and groups reference a `layoutId` instead of a single playlist; a plain playlist becomes the "full screen" layout, so existing setups keep working.
- The player renders a CSS grid; each zone runs its own `PlaylistPlayer` with independent timers. The engine already supports this; today it just runs once per screen.
- Offline (Phase 2) extends naturally: a screen downloads media for every zone in its layouts.
- Admin preview, live thumbnails and status show the whole layout. Heartbeats report what each zone is showing.
- Proof of play becomes per zone.

### Effort
- Layout model, presets, player rendering: about 2 days
- Visual grid editor (drag to resize or merge zones): about 2–3 days
- Adaptive "auto" zones: about 1–2 days
- **Total: about 5–7 days**

---

### What v1 shipped
- Decisions: presets plus sliders for column widths, row heights and spacing (no free drag editor yet); fit modes and shape warnings (no adaptive zones yet).
- 7 landscape and 2 portrait presets; zone types: playlist, clock, ticker.
- A Layouts page (`#/layouts`) with a live, clickable preview; per-zone name, type, playlist, Fill/Fit and ticker text; a shape readout (wide, tall or square, with ratio); warnings when most of a zone's media is a different shape; duplicate and delete.
- Layouts can be assigned anywhere a playlist can (group default, time slot, screen override); the `playlistId` fields hold a playlist or layout id.
- The player renders layouts with independent zone timers; heartbeats report each zone's current item; admin thumbnails render the whole layout.
- Offline prep downloads every zone's media. Upload now records image and video sizes for the shape warnings.
- Older workspaces get two sample layouts ("Lobby split", "Bento showcase") once, through `upgradeState`.

## Part 2: Video walls (several screens as one)

### What the admin can do
- Create a **Wall**: choose the arrangement (columns × rows), screen size and orientation, and optionally the **bezel width** so content lines up across the frames between panels.
- Assign each physical screen to a tile position: pair screens as usual, then drag them into the wall's grid, or flash **Identify** on each to see which is which.
- Play content across the whole wall (one image or video spread over all panels), or put a layout on the wall (e.g. a hero video spanning 3 panels plus info zones on the 4th).
- Monitor the wall as one unit: one preview of the full canvas, per-tile status, and a warning when a tile is offline or out of sync.

### How it works technically
- **Each screen renders only its slice.** Every tile loads the same full-size canvas (layout, media, timers) and shows only its rectangle, offset by its position plus the bezel compensation. No video splitter hardware is needed.
- **Keeping tiles in sync** is the hard part:
  - *Images and slides:* a shared clock is enough. Tiles agree on the server's time (measured offset, NTP-style), and every slide change happens on a schedule ("slide 4 starts at 12:00:30.000"), not on local timers. Expect transitions to line up within about 50 ms.
  - *Video:* all tiles start the same file at the same planned moment, then continuously nudge playback speed slightly (±2–5%) or skip to stay within about 1–2 frames of the shared clock.
  - The current polling every few seconds doesn't affect this: timing comes from the shared clock, not from messages.
- Offline: tiles keep playing from saved content using their last known clock offset; they drift slowly and resync when back online.
- Resolution: each tile must download the full-size media and decode it. 4K video across 4 panels means each panel decodes 4K, which cheap TV hardware may not manage. Large walls may need per-tile pre-cropped video renditions (processed on upload) or stronger players such as mini PCs.

### Constraints to be honest about
- Browser sync is good but not frame-perfect. Fine for ads and slides; professional rental walls with genlock hardware are tighter.
- All tiles should be the same model and settings (brightness, colour, resolution); mixed TVs look mismatched even when in sync.
- Bezels are physical. Compensation hides content behind the frames (so lines look continuous) rather than removing the gaps.
- TV browsers vary in video smoothness; walls should use the recommended hardware (Samsung signage, identical Android boxes or mini PCs).

### Effort
- Wall model, tile assignment UI, canvas slicing with bezel compensation: about 2–3 days
- Clock sync and scheduled transitions (images and slides): about 1–2 days
- Video sync (rate nudging), testing on real panels: about 2–3 days
- Pre-cropped renditions for weak hardware (optional): about 2 days
- **Total: about 5–8 days**, plus testing on at least 2 identical physical screens

---

### What v1 shipped (walls)
- A Walls page (`#/walls`): arrangement 1–4 columns × 1–4 rows, tile orientation, bezel slider, content (a playlist or a layout), a screen per tile (a screen moves off any other tile), Identify tiles, and a live preview showing tile labels, status and bezel lines. Warns when tiles report different screen sizes.
- Shared server clock (`src/lib/clock.ts`): sync replies carry server time; the lowest-round-trip sample is kept and saved for offline use.
- Clock-synced playback: `PlaylistPlayer` with `sync` works out the current item from the shared clock and wakes exactly at boundaries; layout zones and tickers follow the same clock; videos correct drift by jumping (over 0.5 s) or by playing at 95–105% speed.
- Each tile renders the full canvas and shifts it to show its own slice (`WallSlice`), with bezel compensation.
- Wall membership takes priority over a screen's override and group; the Screens page shows "Wall tile N of …" and disables Plays for tiles; offline prep includes the wall's content; Identify shows the tile number.
- Verified locally with two player tabs as a 2 × 1 wall: slide changes landed within 1–2 ms of each other.

### Free grid editor and adaptive zones (shipped)
- Drag the lines between columns and rows in the preview (arrow keys work too); add or remove columns and rows (up to 6 each); click a dashed empty cell to add a zone; set each zone's start column and row and its span (overlaps and out-of-grid moves are refused); remove zones.
- Adaptive zones: an "Adapt to content" switch on playlist zones. Between slides, the zone's columns (or rows, if it spans every column) resize so the zone matches the current item's shape, between half and twice its designed size and at most 85% of the screen; other tracks give way, with a smooth transition where the browser supports it. Uses image and video sizes recorded on upload (sample ads get theirs through `upgradeState`). Deterministic, so it stays in step on video walls.

## Suggested order
1. **Layouts first** (Part 1, without the adaptive zones). They're the foundation, since a wall is essentially a big layout split across screens, and single screens benefit immediately.
2. **Video walls** for images and slides (clock sync and slicing).
3. **Wall video sync**, then **adaptive zones**.

## Open decisions
1. Layout editor: presets only to start, or the free drag-to-resize grid editor from day one?
2. Adaptive zones: worth it for v1, or keep fit modes and aspect warnings only?
3. Video walls: which arrangements matter first (2×1, 2×2, 3×1, larger)? Do you have identical screens to test with?
4. Should walls support **video spanning tiles** in the first version, or start with images and slides?
