import { useEffect, useMemo, useRef, useState } from 'react';
import type { Media, Playlist } from '../lib/types';
import { Slide } from './Slide';

/**
 * The playback engine shared by the player and previews: walks the playlist
 * and crossfades between items.
 *
 * - Free-running (default): starts at the first item when the playlist changes
 *   and advances on local timers.
 * - Clock-synced (`sync` given): the current item is worked out from a shared
 *   clock, so every screen using the same clock shows the same item at the
 *   same moment. Video wall tiles use this to change in step.
 */
export function PlaylistPlayer({
  playlist,
  media,
  onItem,
  skipWeb = false,
  sync,
}: {
  playlist: Playlist;
  media: Media[];
  onItem?: (mediaId: string) => void;
  /** Leave out web-page slides (used while the screen is offline, where they'd show blank). */
  skipWeb?: boolean;
  /** A shared clock (ms). When given, playback follows it instead of local timers. */
  sync?: () => number;
}) {
  const byId = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const all = playlist.items;
  const items = useMemo(() => (skipWeb ? all.filter((i) => byId.get(i.mediaId)?.kind !== 'web') : all), [all, byId, skipWeb]);
  const [pos, setPos] = useState({ index: 0, cycle: 0, startedAt: 0 });
  const [prev, setPrev] = useState<{ index: number; cycle: number } | null>(null);
  const epoch = `${playlist.id}:${playlist.updatedAt}:${skipWeb ? 'offline' : 'online'}`;
  const onItemRef = useRef(onItem);
  onItemRef.current = onItem;
  const syncRef = useRef(sync);
  syncRef.current = sync;
  const total = items.reduce((t, i) => t + i.duration * 1000, 0);

  // Free-running: restart at the first item when the playlist changes.
  useEffect(() => {
    if (sync) return;
    setPos({ index: 0, cycle: 0, startedAt: Date.now() });
    setPrev(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [epoch]);

  // Clock-synced: find where the shared clock is in the loop, and wake up exactly at the next boundary.
  useEffect(() => {
    if (!sync || !items.length || total <= 0) return;
    let timer: number | undefined;
    const step = () => {
      const now = syncRef.current!();
      const cycle = Math.floor(now / total);
      let t = now - cycle * total;
      let index = 0;
      while (index < items.length - 1 && t >= items[index].duration * 1000) {
        t -= items[index].duration * 1000;
        index++;
      }
      const startedAt = now - t;
      setPos((p) => {
        if (p.index === index && p.cycle === cycle) return p;
        if (p.startedAt) setPrev({ index: p.index, cycle: p.cycle });
        return { index, cycle, startedAt };
      });
      timer = window.setTimeout(step, Math.max(20, items[index].duration * 1000 - t + 5));
    };
    step();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!sync, epoch, total, items.length]);

  const safeIndex = items.length ? pos.index % items.length : 0;
  const current = items[safeIndex];

  // Free-running timer.
  useEffect(() => {
    if (!current) return;
    onItemRef.current?.(current.mediaId);
    if (sync || items.length < 2) return;
    const id = window.setTimeout(() => {
      setPrev({ index: safeIndex, cycle: pos.cycle });
      setPos((p) => ({ index: (p.index + 1) % items.length, cycle: p.index + 1 >= items.length ? p.cycle + 1 : p.cycle, startedAt: Date.now() }));
    }, current.duration * 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeIndex, pos.cycle, epoch, items.length, !!sync]);

  useEffect(() => {
    if (prev === null) return;
    const id = window.setTimeout(() => setPrev(null), 700);
    return () => clearTimeout(id);
  }, [prev]);

  if (!current) return null;
  return (
    <div className="pp">
      {prev !== null && items[prev.index] && (
        <div className="pp-layer pp-out" key={`out-${items[prev.index].id}-${prev.cycle}-${prev.index}`}>
          <Slide media={byId.get(items[prev.index].mediaId)} live />
        </div>
      )}
      <div className="pp-layer pp-in" key={`in-${current.id}-${pos.cycle}-${safeIndex}-${epoch}`}>
        <Slide
          media={byId.get(current.mediaId)}
          live
          loop={items.length === 1}
          sync={sync ? { clock: sync, startedAt: pos.startedAt } : undefined}
        />
      </div>
    </div>
  );
}
