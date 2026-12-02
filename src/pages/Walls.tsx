import { useState } from 'react';
import { plural } from '../lib/format';
import { useStore } from '../lib/store';
import { assignTile, createWall, deleteWall, updateWall } from '../lib/actions';
import { contentById } from '../lib/layouts';
import { lastSeen, sendCommand, statusOf, useHeartbeats } from '../lib/live';
import { wallOf, type Resolution } from '../lib/schedule';
import type { Wall } from '../lib/types';
import { WallContent, wallAspect } from '../components/WallCanvas';
import { ContentOptions } from '../components/ContentOptions';
import { Button, EmptyState, SegmentedControl, Select, StatusPill } from '../ui/adspace';
import { IconPlus } from '../ui/icons';
import { toast } from '../ui/toast';
import { go } from '../App';

/** A small schematic of a wall's tiles. */
function WallDiagram({ wall }: { wall: Wall }) {
  return (
    <span className="wall-diagram" style={{ gridTemplateColumns: `repeat(${wall.cols}, 1fr)`, aspectRatio: String(wallAspect(wall)) }} aria-hidden="true">
      {Array.from({ length: wall.cols * wall.rows }, (_, i) => (
        <span key={i} className={wall.tiles[`${i % wall.cols},${Math.floor(i / wall.cols)}`] ? 'is-set' : ''} />
      ))}
    </span>
  );
}

export function WallsPage({ selectedId }: { selectedId?: string }) {
  const state = useStore();
  const walls = state.walls ?? [];
  const selected = walls.find((w) => w.id === selectedId) ?? walls[0];

  function add() {
    const w = createWall(`Wall ${walls.length + 1}`);
    go(`walls/${w.id}`);
    toast('Wall created. Choose its arrangement, then put a screen on each tile.');
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Video walls</h1>
          <p className="page-sub">Combine identical screens mounted together into one big canvas. Each screen shows its slice, kept in step by a shared clock.</p>
        </div>
        <Button variant="filled" icon={<IconPlus />} onClick={add}>New wall</Button>
      </header>

      {walls.length === 0 ? (
        <EmptyState
          title="No video walls yet"
          body="Pair the screens as usual, create a wall with their arrangement (for example 2 × 2), then place each screen on its tile."
          action={<Button variant="filled" onClick={add}>New wall</Button>}
        />
      ) : (
        <div className="master-detail">
          <nav className="pl-list ds-group-body" aria-label="Video walls">
            {walls.map((w) => (
              <a key={w.id} href={`#/walls/${w.id}`} className="ds-row pl-link layout-link" aria-current={w.id === selected?.id ? 'true' : undefined}>
                <WallDiagram wall={w} />
                <div className="ds-row-main">
                  <span className="ds-row-title">{w.name || 'Untitled wall'}</span>
                  <span className="ds-row-sub">
                    {w.cols} × {w.rows} · {Object.keys(w.tiles).filter((k) => isInside(w, k)).length} of {plural(w.cols * w.rows, 'tile')} set
                  </span>
                </div>
              </a>
            ))}
          </nav>
          {selected && <WallEditor key={selected.id} wall={selected} />}
        </div>
      )}
    </div>
  );
}

const isInside = (w: Wall, key: string) => {
  const [c, r] = key.split(',').map(Number);
  return c < w.cols && r < w.rows;
};

function WallEditor({ wall }: { wall: Wall }) {
  const state = useStore();
  const readHb = useHeartbeats();
  const [confirm, setConfirm] = useState(false);
  const now = Date.now();
  const content = contentById(state, wall.contentId);
  const res: Resolution = content?.playable
    ? content.type === 'playlist'
      ? { playlist: content.playlist, name: content.name, source: 'wall' }
      : { playlist: null, layout: content.layout, name: content.name, source: 'wall' }
    : { playlist: null, source: 'none' };

  const tiles = Array.from({ length: wall.rows * wall.cols }, (_, i) => {
    const c = i % wall.cols;
    const r = Math.floor(i / wall.cols);
    const screen = state.screens.find((s) => s.id === wall.tiles[`${c},${r}`]);
    const hb = screen ? readHb(screen.id) : null;
    return { c, r, n: i + 1, screen, hb, status: screen ? statusOf(hb, now) : null };
  });
  const online = tiles.filter((t) => t.status === 'online');
  const sizes = [...new Set(online.map((t) => `${t.hb?.width}×${t.hb?.height}`))];
  const unassigned = tiles.filter((t) => !t.screen).length;

  // Tile and bezel geometry in % of the preview box.
  const tw = wall.orientation === 'landscape' ? 16 : 9;
  const th = wall.orientation === 'landscape' ? 9 : 16;
  const b = (wall.bezel / 100) * tw;
  const W = wall.cols * tw + (wall.cols - 1) * b;
  const H = wall.rows * th + (wall.rows - 1) * b;
  const box = (c: number, r: number) => ({ left: `${((c * (tw + b)) / W) * 100}%`, top: `${((r * (th + b)) / H) * 100}%`, width: `${(tw / W) * 100}%`, height: `${(th / H) * 100}%` });

  async function identifyAll() {
    const targets = tiles.filter((t) => t.status === 'online' && t.screen);
    if (!targets.length) return toast('No tiles are online to identify.');
    await Promise.all(targets.map((t) => sendCommand(t.screen!.id, 'identify').catch(() => {})));
    toast(`Showing tile numbers on ${targets.length} screen${targets.length > 1 ? 's' : ''}`);
  }

  return (
    <section className="pl-editor">
      <div className="pl-head">
        <input className="title-input" aria-label="Wall name" placeholder="Untitled wall" value={wall.name} onChange={(e) => updateWall(wall.id, { name: e.target.value })} />
        <div className="row-gap wrap">
          <Button onClick={identifyAll}>Identify tiles</Button>
        </div>
      </div>
      <p className="muted small">
        {online.length} of {plural(wall.cols * wall.rows, 'tile')} online
        {unassigned ? ` · ${unassigned} tile${unassigned > 1 ? 's' : ''} without a screen` : ''} · {content ? `Plays ${content.name}${content.type === 'layout' ? ' (layout)' : ''}` : 'Nothing set to play'}
      </p>

      <div className="wall-preview" style={{ aspectRatio: String(wallAspect(wall)) }}>
        <div className="wall-preview-canvas">{(res.playlist || res.layout) && <WallContent state={state} res={res} />}</div>
        <div className="wall-preview-overlay">
          {Array.from({ length: wall.cols - 1 }, (_, k) => (
            <span key={`v${k}`} className="wall-bezel" style={{ left: `${(((k + 1) * tw + k * b) / W) * 100}%`, width: `${(b / W) * 100}%`, top: 0, bottom: 0 }} />
          ))}
          {Array.from({ length: wall.rows - 1 }, (_, k) => (
            <span key={`h${k}`} className="wall-bezel" style={{ top: `${(((k + 1) * th + k * b) / H) * 100}%`, height: `${(b / H) * 100}%`, left: 0, right: 0 }} />
          ))}
          {tiles.map((t) => (
            <div key={t.n} className={`wall-tile is-${t.status ?? 'empty'}`} style={box(t.c, t.r)}>
              <span className="wall-tile-label">
                Tile {t.n}
                {t.screen ? ` · ${t.screen.name}` : ' · no screen'}
              </span>
            </div>
          ))}
        </div>
      </div>
      <p className="muted small">The dark lines are the bezels: content behind them is hidden, so pictures line up across screens.</p>

      {sizes.length > 1 && (
        <p className="warning-note">Tiles report different screen sizes ({sizes.join(', ')}). Use identical screens and settings, or the picture won’t line up.</p>
      )}

      <div className="wall-settings">
        <div className="form">
          <div className="wall-grid-row">
            <Select label="Columns" value={wall.cols} onChange={(e) => updateWall(wall.id, { cols: Number(e.target.value) })}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </Select>
            <Select label="Rows" value={wall.rows} onChange={(e) => updateWall(wall.id, { rows: Number(e.target.value) })}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </Select>
          </div>
          <div className="ds-field">
            <span className="ds-field-label">Each screen is</span>
            <SegmentedControl
              label="Tile orientation"
              value={wall.orientation}
              onChange={(orientation) => updateWall(wall.id, { orientation })}
              options={[{ value: 'landscape', label: 'Landscape' }, { value: 'portrait', label: 'Portrait' }]}
            />
          </div>
          <label className="slider">
            <span>Bezel</span>
            <input type="range" min={0} max={6} step={0.25} value={wall.bezel} onChange={(e) => updateWall(wall.id, { bezel: Number(e.target.value) })} />
            <output>{wall.bezel ? `${wall.bezel}%` : 'None'}</output>
          </label>
          <p className="muted small">Bezel = the frame between two screens, as a share of one screen’s width. Measure it once: (left frame + right frame) ÷ screen width.</p>
          <Select label="Plays" value={wall.contentId ?? ''} onChange={(e) => updateWall(wall.id, { contentId: e.target.value || null })}>
            <option value="">Nothing</option>
            <ContentOptions state={state} />
          </Select>
        </div>

        <div className="form">
          <span className="ds-field-label">Screens on each tile</span>
          <div className="tile-assign">
            {tiles.map((t) => (
              <div key={t.n} className="tile-cell">
                <span className="tile-cell-head">
                  <span>
                    Tile {t.n} <span className="muted tile-pos">· column {t.c + 1}, row {t.r + 1}</span>
                  </span>
                  {t.status && <StatusPill status={t.status}>{t.status === 'online' ? 'Online' : t.status === 'stale' ? 'Not reporting' : t.status === 'idle' ? 'Not connected' : 'Offline'}</StatusPill>}
                </span>
                <select
                  className="ds-input"
                  aria-label={`Screen for tile ${t.n}`}
                  value={t.screen?.id ?? ''}
                  onChange={(e) => {
                    assignTile(wall.id, t.c, t.r, e.target.value || null);
                    if (e.target.value) toast(`Tile ${t.n} assigned. That screen now plays its slice of the wall.`);
                  }}
                >
                  <option value="">No screen</option>
                  {state.screens.map((s) => {
                    const other = wallOf(state, s.id);
                    const elsewhere = other && (other.wall.id !== wall.id || other.c !== t.c || other.r !== t.r);
                    return (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {elsewhere ? ` (moves from ${other.wall.id === wall.id ? `tile ${other.r * wall.cols + other.c + 1}` : other.wall.name})` : ''}
                      </option>
                    );
                  })}
                </select>
                {t.screen && t.status !== 'online' && <span className="muted small">{lastSeen(t.hb, now)}</span>}
              </div>
            ))}
          </div>
          <p className="muted small">Not sure which screen is which? Click Identify tiles: each screen shows its tile number.</p>
        </div>
      </div>

      <div className="danger-zone">
        {confirm ? (
          <div className="row-gap wrap">
            <span className="small">Delete this wall? Its screens go back to playing their own group’s schedule.</span>
            <Button
              variant="destructive"
              onClick={() => {
                deleteWall(wall.id);
                go('walls');
                toast(`Deleted ${wall.name || 'wall'}`);
              }}
            >
              Delete
            </Button>
            <Button onClick={() => setConfirm(false)}>Cancel</Button>
          </div>
        ) : (
          <Button variant="destructive" size="sm" onClick={() => setConfirm(true)}>Delete wall</Button>
        )}
      </div>
    </section>
  );
}
