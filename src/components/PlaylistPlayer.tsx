import { useEffect, useMemo, useRef, useState } from 'react';
import type { Media, Playlist } from '../lib/types';
import { Slide } from './Slide';

/**
 * The playback engine shared by the player and previews: walks the playlist
 * on a timer and crossfades between items. It restarts when the playlist
 * changes, which is how a publish reaches the screen.
 */
export function PlaylistPlayer({
  playlist,
  media,
  onItem,
  skipWeb = false,
}: {
  playlist: Playlist;
  media: Media[];
  onItem?: (mediaId: string) => void;
  /** Leave out web-page slides (used while the screen is offline, where they'd show blank). */
  skipWeb?: boolean;
}) {
  const byId = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const all = playlist.items;
  const items = useMemo(() => (skipWeb ? all.filter((i) => byId.get(i.mediaId)?.kind !== 'web') : all), [all, byId, skipWeb]);
  const [index, setIndex] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const epoch = `${playlist.id}:${playlist.updatedAt}:${skipWeb ? 'offline' : 'online'}`;
  const onItemRef = useRef(onItem);
  onItemRef.current = onItem;

  useEffect(() => {
    setIndex(0);
    setPrev(null);
  }, [epoch]);

  const safeIndex = items.length ? index % items.length : 0;
  const current = items[safeIndex];

  useEffect(() => {
    if (!current) return;
    onItemRef.current?.(current.mediaId);
    if (items.length < 2) return;
    const id = window.setTimeout(advance, current.duration * 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeIndex, epoch, items.length]);

  function advance() {
    setPrev(safeIndex);
    setIndex((i) => (i + 1) % items.length);
  }

  useEffect(() => {
    if (prev === null) return;
    const id = window.setTimeout(() => setPrev(null), 700);
    return () => clearTimeout(id);
  }, [prev]);

  if (!current) return null;
  return (
    <div className="pp">
      {prev !== null && items[prev] && (
        <div className="pp-layer pp-out" key={`out-${items[prev].id}-${prev}`}>
          <Slide media={byId.get(items[prev].mediaId)} live />
        </div>
      )}
      <div className="pp-layer pp-in" key={`in-${current.id}-${safeIndex}-${epoch}`}>
        <Slide media={byId.get(current.mediaId)} live />
      </div>
    </div>
  );
}
