import { useState } from 'react';
import { plural } from '../lib/format';
import { useStore } from '../lib/store';
import { addToPlaylist, createPlaylist, deletePlaylist, updatePlaylist } from '../lib/actions';
import { formatDuration, playlistSeconds } from '../lib/schedule';
import type { Media, Playlist } from '../lib/types';
import { Stage } from '../components/Stage';
import { Slide } from '../components/Slide';
import { PlaylistPlayer } from '../components/PlaylistPlayer';
import { Button, EmptyState, Sheet, TextField } from '../ui/adspace';
import { IconDown, IconPlay, IconPlus, IconTrash, IconUp } from '../ui/icons';
import { toast } from '../ui/toast';
import { useFlip } from '../ui/useFlip';
import { go } from '../App';

export function PlaylistsPage({ selectedId }: { selectedId?: string }) {
  const state = useStore();
  const selected = state.playlists.find((p) => p.id === selectedId) ?? state.playlists[0];

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Playlists</h1>
          <p className="page-sub">A playlist is an ordered loop of media. Schedules decide when it plays.</p>
        </div>
        <Button
          variant="filled"
          icon={<IconPlus />}
          onClick={() => {
            const p = createPlaylist('Untitled playlist');
            go(`playlists/${p.id}`);
            toast('Playlist created. Give it a name and add media.');
          }}
        >
          New playlist
        </Button>
      </header>

      <div className="master-detail">
        <nav className="pl-list ds-group-body" aria-label="Playlists">
          {state.playlists.map((p) => (
            <a key={p.id} href={`#/playlists/${p.id}`} className="ds-row pl-link" aria-current={p.id === selected?.id ? 'true' : undefined}>
              <div className="ds-row-main">
                <span className="ds-row-title">{p.name || 'Untitled playlist'}</span>
                <span className="ds-row-sub">
                  {plural(p.items.length, 'item')} · {formatDuration(playlistSeconds(p))}
                </span>
              </div>
            </a>
          ))}
        </nav>
        {selected ? (
          <PlaylistEditor key={selected.id} playlist={selected} />
        ) : (
          <EmptyState title="No playlists yet" body="Create one, then add slides, images and videos to it." />
        )}
      </div>
    </div>
  );
}

const Grip = () => (
  <svg viewBox="0 0 10 16" width="10" height="16" fill="currentColor" aria-hidden="true">
    <circle cx="2.5" cy="3" r="1.4" /><circle cx="7.5" cy="3" r="1.4" /><circle cx="2.5" cy="8" r="1.4" /><circle cx="7.5" cy="8" r="1.4" /><circle cx="2.5" cy="13" r="1.4" /><circle cx="7.5" cy="13" r="1.4" />
  </svg>
);

function PlaylistEditor({ playlist }: { playlist: Playlist }) {
  const state = useStore();
  const [picking, setPicking] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [drag, setDrag] = useState<{ from: number; over: number | null } | null>(null);
  const list = useFlip<HTMLOListElement>(playlist.items.map((i) => i.id).join());
  const byId = new Map(state.media.map((m) => [m.id, m]));
  const usedBy = [
    ...state.groups.filter((g) => g.defaultPlaylistId === playlist.id).map((g) => `${g.name} (default)`),
    ...state.schedules.filter((s) => s.playlistId === playlist.id).map((s) => state.groups.find((g) => g.id === s.groupId)?.name ?? ''),
    ...state.screens.filter((s) => s.playlistOverride === playlist.id).map((s) => `${s.name} (override)`),
    ...(state.layouts ?? []).filter((l) => l.zones.some((z) => z.playlistId === playlist.id)).map((l) => `${l.name} (layout zone)`),
  ];

  const setItems = (items: Playlist['items']) => updatePlaylist(playlist.id, { items });
  const moveTo = (from: number, to: number) => {
    if (from === to) return;
    const items = [...playlist.items];
    const [it] = items.splice(from, 1);
    items.splice(to, 0, it);
    setItems(items);
  };
  const remove = (id: string) => {
    const before = playlist.items;
    const name = byId.get(before.find((x) => x.id === id)?.mediaId ?? '')?.name ?? 'Item';
    setItems(before.filter((x) => x.id !== id));
    toast(`Removed ${name}`, { label: 'Undo', run: () => updatePlaylist(playlist.id, { items: before }) });
  };

  return (
    <section className="pl-editor">
      <div className="pl-head">
        <input
          className="title-input"
          aria-label="Playlist name"
          placeholder="Untitled playlist"
          value={playlist.name}
          onChange={(e) => updatePlaylist(playlist.id, { name: e.target.value })}
        />
        <div className="row-gap wrap">
          <Button icon={<IconPlay />} disabled={!playlist.items.length} onClick={() => setPreviewing(true)}>Preview</Button>
          <Button variant="tinted" icon={<IconPlus />} onClick={() => setPicking(true)}>Add media</Button>
        </div>
      </div>
      <p className="muted small">
        <span className="pl-total">
          {plural(playlist.items.length, 'item')} · loops every {formatDuration(playlistSeconds(playlist))}
        </span>{' '}
        · {usedBy.length ? `Plays on ${[...new Set(usedBy)].join(', ')}` : 'Not scheduled anywhere'}
      </p>

      {playlist.items.length === 0 ? (
        <EmptyState
          title="This playlist is empty"
          body="Add slides, images, videos or web pages from your library."
          action={<Button variant="filled" onClick={() => setPicking(true)}>Add media</Button>}
        />
      ) : (
        <>
          <ol className="pl-items ds-group-body" ref={list} aria-label="Playlist items. Drag to reorder, or use the move buttons.">
            {playlist.items.map((it, i) => {
              const m = byId.get(it.mediaId);
              const over = drag && drag.over === i && drag.from !== i ? (drag.from < i ? ' drop-below' : ' drop-above') : '';
              return (
                <li
                  key={it.id}
                  data-flip={it.id}
                  className={`ds-row pl-item${drag?.from === i ? ' is-dragging' : ''}${over}`}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', it.id);
                    setDrag({ from: i, over: i });
                  }}
                  onDragOver={(e) => {
                    if (!drag) return;
                    e.preventDefault();
                    if (drag.over !== i) setDrag({ ...drag, over: i });
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (drag) moveTo(drag.from, i);
                    setDrag(null);
                  }}
                  onDragEnd={() => setDrag(null)}
                >
                  <span className="grip" title="Drag to reorder" aria-hidden="true">
                    <Grip />
                  </span>
                  <span className="pl-index">{i + 1}</span>
                  <div className="pl-thumb">
                    <Stage>
                      <Slide media={m} />
                    </Stage>
                  </div>
                  <div className="ds-row-main">
                    <span className="ds-row-title">{m?.name ?? 'Removed'}</span>
                    <span className="ds-row-sub">{m?.kind === 'text' ? 'Slide' : m ? m.kind[0].toUpperCase() + m.kind.slice(1) : ''}</span>
                  </div>
                  <label className="dur">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={2}
                      max={600}
                      value={it.duration}
                      aria-label={`Seconds for ${m?.name}`}
                      onChange={(e) => setItems(playlist.items.map((x) => (x.id === it.id ? { ...x, duration: Number(e.target.value) || x.duration } : x)))}
                    />
                    <span>s</span>
                  </label>
                  <div className="pl-actions">
                    <Button variant="plain" size="sm" icon={<IconUp />} aria-label={`Move ${m?.name} up`} disabled={i === 0} onClick={() => moveTo(i, i - 1)} />
                    <Button variant="plain" size="sm" icon={<IconDown />} aria-label={`Move ${m?.name} down`} disabled={i === playlist.items.length - 1} onClick={() => moveTo(i, i + 1)} />
                    <Button variant="plain" size="sm" icon={<IconTrash />} aria-label={`Remove ${m?.name} from playlist`} onClick={() => remove(it.id)} />
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="muted small">Drag rows by the handle to reorder. Changes reach screens immediately.</p>
        </>
      )}

      <div className="danger-zone">
        {confirm ? (
          <div className="row-gap wrap">
            <span className="small">Delete this playlist{usedBy.length ? ' and the schedules that use it' : ''}? This can't be undone.</span>
            <Button
              variant="destructive"
              onClick={() => {
                const name = playlist.name;
                deletePlaylist(playlist.id);
                go('playlists');
                toast(`Deleted ${name || 'playlist'}`);
              }}
            >
              Delete
            </Button>
            <Button onClick={() => setConfirm(false)}>Cancel</Button>
          </div>
        ) : (
          <Button variant="destructive" size="sm" onClick={() => setConfirm(true)}>Delete playlist</Button>
        )}
      </div>

      {picking && (
        <MediaPicker
          onClose={() => setPicking(false)}
          onPick={(ms) => {
            addToPlaylist(playlist.id, ms);
            toast(`Added ${ms.length} item${ms.length > 1 ? 's' : ''} to ${playlist.name || 'the playlist'}`);
          }}
        />
      )}
      {previewing && (
        <Sheet title={`Preview · ${playlist.name}`} wide onClose={() => setPreviewing(false)}>
          <Stage>
            <PlaylistPlayer playlist={playlist} media={state.media} />
          </Stage>
        </Sheet>
      )}
    </section>
  );
}

function MediaPicker({ onClose, onPick }: { onClose: () => void; onPick: (m: Media[]) => void }) {
  const state = useStore();
  const [chosen, setChosen] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const shown = state.media.filter((m) => m.name.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  return (
    <Sheet
      title="Add media"
      wide
      onClose={onClose}
      footer={(close) => (
        <>
          <span className="muted small" style={{ marginRight: 'auto', alignSelf: 'center' }}>
            {chosen.length ? `${chosen.length} selected, added in the order you picked them` : 'Pick one or more items'}
          </span>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="filled"
            disabled={!chosen.length}
            onClick={() => {
              onPick(chosen.map((id) => state.media.find((m) => m.id === id)!));
              close();
            }}
          >
            {chosen.length ? `Add ${chosen.length}` : 'Add'}
          </Button>
        </>
      )}
    >
      <TextField type="search" placeholder="Search media" aria-label="Search media" value={q} onChange={(e) => setQ(e.target.value)} />
      {shown.length === 0 ? (
        <p className="muted" style={{ marginTop: 16 }}>Nothing matches “{q}”.</p>
      ) : (
        <div className="media-grid picker">
          {shown.map((m) => {
            const n = chosen.indexOf(m.id);
            return (
              <button key={m.id} type="button" className="media-card" aria-pressed={n >= 0} onClick={() => toggle(m.id)}>
                <Stage>
                  <Slide media={m} />
                </Stage>
                {n >= 0 && <span className="pick-badge">{n + 1}</span>}
                <div className="media-meta">
                  <div className="media-name">{m.name}</div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
