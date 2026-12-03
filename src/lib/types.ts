/** Why a screen is playing what it plays. */
export type PlaySource = 'wall' | 'override' | 'schedule' | 'default' | 'none';

export type MediaKind = 'image' | 'video' | 'web' | 'text' | 'clock';
export type SlideTheme = 'midnight' | 'blue' | 'sunbeam' | 'paper' | 'green' | 'orange';

export interface TextContent {
  layout: 'hero' | 'list';
  eyebrow: string;
  headline: string;
  body: string;
  theme: SlideTheme;
}

export interface Media {
  id: string;
  name: string;
  kind: MediaKind;
  /** Default seconds on screen when added to a playlist. */
  duration: number;
  createdAt: number;
  /** Where the file lives: Blob storage, /samples, or a web page address. */
  url?: string;
  text?: TextContent;
  size?: number;
  /** Pixel size, used to warn when content and zone shapes clash. */
  width?: number;
  height?: number;
}

export interface PlaylistItem { id: string; mediaId: string; duration: number }
export interface Playlist { id: string; name: string; items: PlaylistItem[]; updatedAt: number }

/**
 * A layout splits one screen into zones (a bento grid). Each zone plays its own
 * content on its own timer. Wherever a playlist can be assigned (group default,
 * time slot, screen override), a layout can be assigned instead: the `playlistId`
 * fields hold either a playlist id or a layout id.
 */
export type ZoneKind = 'playlist' | 'clock' | 'ticker';
export interface Zone {
  id: string;
  name: string;
  /** Grid position: column, row, and how many columns and rows it spans. */
  c: number;
  r: number;
  cs: number;
  rs: number;
  kind: ZoneKind;
  playlistId?: string | null;
  /** fit = show the whole image or video (blurred backdrop fills the rest); fill = crop to fill the zone. */
  fit: 'fit' | 'fill';
  /** Text for ticker zones. */
  text?: string;
  /** Grow or shrink between slides so each item fits its shape; neighbouring zones give way. */
  adaptive?: boolean;
}
export interface Layout {
  id: string;
  name: string;
  orientation: 'landscape' | 'portrait';
  /** Relative column widths and row heights (fr units). */
  cols: number[];
  rows: number[];
  /** Space between zones, as % of the screen's shorter side. */
  gap: number;
  zones: Zone[];
  updatedAt: number;
}

/**
 * A video wall: several identical screens mounted together to act as one big
 * canvas. Each tile screen renders only its slice of the canvas; a shared clock
 * keeps the tiles in step.
 */
export interface Wall {
  id: string;
  name: string;
  cols: number;
  rows: number;
  /** Orientation of each tile screen. */
  orientation: 'landscape' | 'portrait';
  /** Width of the frame between neighbouring screens, as % of a tile's width. Content behind it is hidden so lines stay straight. */
  bezel: number;
  /** What plays across the whole wall: a playlist or layout id. */
  contentId: string | null;
  /** Tile position "col,row" → screen id. */
  tiles: Record<string, string>;
  updatedAt: number;
}

export interface Group { id: string; name: string; defaultPlaylistId: string | null }

export interface Screen {
  id: string;
  name: string;
  groupId: string;
  location: string;
  orientation: 'landscape' | 'portrait';
  /** Always play this playlist on this screen, ignoring its group's schedule. */
  playlistOverride?: string | null;
  pairedAt: number;
}

export interface Schedule {
  id: string;
  groupId: string;
  playlistId: string;
  /** 0 = Sunday … 6 = Saturday */
  days: number[];
  start: string; // "HH:MM"
  end: string; // "HH:MM"
  priority: number;
}

export interface State {
  version: number;
  media: Media[];
  playlists: Playlist[];
  groups: Group[];
  screens: Screen[];
  schedules: Schedule[];
  layouts: Layout[];
  walls: Wall[];
}

export interface Heartbeat {
  at: number;
  playlistId: string | null;
  mediaId: string | null;
  source: PlaySource;
  width: number;
  height: number;
  online: boolean;
  fullscreen?: boolean;
  /** Whether the player tab is visible (not minimized or in a background tab). */
  visible?: boolean;
  /** Player tabs heard from recently, by tab id. More than one means duplicate players. */
  instances?: Record<string, number>;
  /** The last player tab closed. */
  left?: boolean;
  /** Media saved on the device for offline play. */
  offline?: { cached: number; needed: number };
  /** The most recent stretch when the screen couldn't reach InfoDotNet, reported once it reconnected. */
  lastOutage?: { from: number; to: number; plays: number };
  /** When a layout plays: what each zone is showing (zone id → media id). */
  zones?: Record<string, string>;
  /** Set when the screen plays as a wall tile. */
  wall?: { id: string; c: number; r: number };
  /** What the device's browser can do (see src/lib/caps.ts). */
  caps?: import('./caps').Caps;
}
