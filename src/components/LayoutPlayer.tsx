import { useMemo, useState, type CSSProperties } from 'react';
import { adaptLayout } from '../lib/layouts';
import type { Layout, Media, Playlist, Zone } from '../lib/types';
import { PlaylistPlayer } from './PlaylistPlayer';
import { Slide } from './Slide';

const CLOCK: Media = { id: '__clock', name: 'Clock', kind: 'clock', duration: 0, createdAt: 0 };

/**
 * Renders a multi-zone layout. Live: every zone runs its own playlist on its own
 * timer. Still: each zone shows one item (what a screen reported, or the first
 * item), for thumbnails.
 */
export function LayoutPlayer({
  layout,
  playlists,
  media,
  live = true,
  skipWeb = false,
  zoneMedia,
  onZoneItem,
  selectedZone,
  onSelectZone,
  sync,
}: {
  layout: Layout;
  playlists: Playlist[];
  media: Media[];
  live?: boolean;
  skipWeb?: boolean;
  /** Still mode: what each zone shows (zone id → media id). */
  zoneMedia?: Record<string, string>;
  onZoneItem?: (zoneId: string, mediaId: string) => void;
  /** Editor: highlight and pick zones. */
  selectedZone?: string | null;
  onSelectZone?: (id: string) => void;
  /** Shared clock: zones follow it so separate screens stay in step. */
  sync?: () => number;
}) {
  const byId = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  // Adaptive zones resize to fit what they're showing; track each zone's current item.
  const adaptive = layout.zones.some((z) => z.adaptive && z.kind === 'playlist');
  const [current, setCurrent] = useState<Record<string, string>>({});
  const shown = live ? current : zoneMedia ?? {};
  const sizes = adaptive ? adaptLayout(layout, shown, byId) : layout;
  const style: CSSProperties = {
    gridTemplateColumns: sizes.cols.map((c) => `${c}fr`).join(' '),
    gridTemplateRows: sizes.rows.map((r) => `${r}fr`).join(' '),
    gap: `calc(var(--cqmin) * ${layout.gap})`,
    padding: `calc(var(--cqmin) * ${layout.gap})`,
  };
  return (
    <div className="layout" style={style}>
      {layout.zones.map((z) => {
        const playlist = z.kind === 'playlist' ? playlists.find((p) => p.id === z.playlistId) : undefined;
        const zoneStyle: CSSProperties = { gridColumn: `${z.c + 1} / span ${z.cs}`, gridRow: `${z.r + 1} / span ${z.rs}` };
        const cls = `zone zone-${z.kind} zone-${z.fit}${selectedZone === z.id ? ' is-selected' : ''}${onSelectZone ? ' is-pickable' : ''}`;
        const body =
          z.kind === 'clock' ? (
            <Slide media={CLOCK} />
          ) : z.kind === 'ticker' ? (
            <Ticker text={z.text ?? ''} live={live} sync={sync} />
          ) : !playlist?.items.length ? (
            onSelectZone ? <div className="zone-empty">{z.name}<span>Choose a playlist</span></div> : null
          ) : live ? (
            <PlaylistPlayer
              playlist={playlist}
              media={media}
              skipWeb={skipWeb}
              sync={sync}
              onItem={(id) => {
                if (adaptive) setCurrent((c) => (c[z.id] === id ? c : { ...c, [z.id]: id }));
                onZoneItem?.(z.id, id);
              }}
            />
          ) : (
            <Slide key={zoneMedia?.[z.id] ?? playlist.items[0].mediaId} media={byId.get(zoneMedia?.[z.id] ?? playlist.items[0].mediaId)} />
          );
        return onSelectZone ? (
          <button key={z.id} type="button" className={cls} style={zoneStyle} onClick={() => onSelectZone(z.id)} aria-label={`Zone ${z.name}`} aria-pressed={selectedZone === z.id}>
            {body}
            <span className="zone-tag">{z.name}</span>
          </button>
        ) : (
          <div key={z.id} className={cls} style={zoneStyle}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

/** A scrolling news strip. The duration grows with the text so it reads at a steady pace. */
function Ticker({ text, live, sync }: { text: string; live: boolean; sync?: () => number }) {
  const seconds = Math.max(12, text.length * 0.22);
  // On a wall, start the scroll at the shared clock's position so it flows across tiles.
  const delay = sync ? -((sync() % (seconds * 1000)) / 1000) : 0;
  return (
    <div className="ticker">
      <div className={`ticker-track${live ? '' : ' is-still'}`} style={{ animationDuration: `${seconds}s`, animationDelay: `${delay}s` }}>
        <span>{text}</span>
        <span aria-hidden="true">{text}</span>
      </div>
    </div>
  );
}

export type { Zone };
