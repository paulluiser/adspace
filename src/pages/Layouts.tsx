import { useState } from 'react';
import { useStore } from '../lib/store';
import { createLayout, deleteLayout, duplicateLayout, updateLayout, updateZone } from '../lib/actions';
import { PRESETS, shapeName, zoneAspect, zoneWarning, type Preset } from '../lib/layouts';
import type { Layout, Zone, ZoneKind } from '../lib/types';
import { Stage } from '../components/Stage';
import { LayoutPlayer } from '../components/LayoutPlayer';
import { Button, EmptyState, SegmentedControl, Select, Sheet, TextArea, TextField } from '../ui/adspace';
import { IconPlay, IconPlus } from '../ui/icons';
import { toast } from '../ui/toast';
import { go } from '../App';

/** A small schematic of a layout's grid, for lists and the preset picker. */
export function LayoutDiagram({ layout }: { layout: Pick<Layout, 'cols' | 'rows' | 'orientation'> & { zones: Pick<Zone, 'c' | 'r' | 'cs' | 'rs' | 'kind'>[] } }) {
  return (
    <span
      className={`diagram diagram-${layout.orientation}`}
      style={{ gridTemplateColumns: layout.cols.map((c) => `${c}fr`).join(' '), gridTemplateRows: layout.rows.map((r) => `${r}fr`).join(' ') }}
      aria-hidden="true"
    >
      {layout.zones.map((z, i) => (
        <span key={i} className={`diagram-zone diagram-${z.kind}`} style={{ gridColumn: `${z.c + 1} / span ${z.cs}`, gridRow: `${z.r + 1} / span ${z.rs}` }} />
      ))}
    </span>
  );
}

export function LayoutsPage({ selectedId }: { selectedId?: string }) {
  const state = useStore();
  const layouts = state.layouts ?? [];
  const selected = layouts.find((l) => l.id === selectedId) ?? layouts[0];
  const [picking, setPicking] = useState(false);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Layouts</h1>
          <p className="page-sub">Split a screen into zones, each with its own playlist and timing. Assign a layout anywhere you’d assign a playlist.</p>
        </div>
        <Button variant="filled" icon={<IconPlus />} onClick={() => setPicking(true)}>New layout</Button>
      </header>

      {layouts.length === 0 ? (
        <EmptyState
          title="No layouts yet"
          body="Start from a preset such as Main + sidebar or a 2 × 2 grid, then pick what each zone plays."
          action={<Button variant="filled" onClick={() => setPicking(true)}>New layout</Button>}
        />
      ) : (
        <div className="master-detail">
          <nav className="pl-list ds-group-body" aria-label="Layouts">
            {layouts.map((l) => (
              <a key={l.id} href={`#/layouts/${l.id}`} className="ds-row pl-link layout-link" aria-current={l.id === selected?.id ? 'true' : undefined}>
                <LayoutDiagram layout={l} />
                <div className="ds-row-main">
                  <span className="ds-row-title">{l.name || 'Untitled layout'}</span>
                  <span className="ds-row-sub">
                    {l.zones.length} zones · {l.orientation}
                  </span>
                </div>
              </a>
            ))}
          </nav>
          {selected && <LayoutEditor key={selected.id} layout={selected} />}
        </div>
      )}

      {picking && (
        <PresetPicker
          onClose={() => setPicking(false)}
          onPick={(p) => {
            const l = createLayout(p);
            go(`layouts/${l.id}`);
            toast(`Created ${p.name}. Pick a playlist for each zone.`);
          }}
        />
      )}
    </div>
  );
}

function PresetPicker({ onClose, onPick }: { onClose: () => void; onPick: (p: Preset) => void }) {
  const [orientation, setOrientation] = useState<Layout['orientation']>('landscape');
  const shown = PRESETS.filter((p) => p.orientation === orientation);
  return (
    <Sheet title="New layout" wide onClose={onClose}>
      {(close) => (
        <div className="stack-sm">
          <SegmentedControl
            label="Screen orientation"
            value={orientation}
            onChange={setOrientation}
            options={[{ value: 'landscape', label: 'Landscape' }, { value: 'portrait', label: 'Portrait' }]}
          />
          <div className="preset-grid">
            {shown.map((p) => (
              <button
                key={p.id}
                type="button"
                className="preset-card"
                onClick={() => {
                  onPick(p);
                  close();
                }}
              >
                <LayoutDiagram layout={p} />
                <span className="preset-name">{p.name}</span>
                <span className="preset-desc">{p.description}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}

const KIND_LABEL: Record<ZoneKind, string> = { playlist: 'Playlist', clock: 'Clock', ticker: 'Ticker' };

function LayoutEditor({ layout }: { layout: Layout }) {
  const state = useStore();
  const [zoneId, setZoneId] = useState<string | null>(layout.zones[0]?.id ?? null);
  const [previewing, setPreviewing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const zone = layout.zones.find((z) => z.id === zoneId) ?? layout.zones[0];
  const usedBy = [
    ...state.groups.filter((g) => g.defaultPlaylistId === layout.id).map((g) => `${g.name} (default)`),
    ...state.schedules.filter((s) => s.playlistId === layout.id).map((s) => `${state.groups.find((g) => g.id === s.groupId)?.name ?? ''} (time slot)`),
    ...state.screens.filter((s) => s.playlistOverride === layout.id).map((s) => `${s.name} (override)`),
  ];
  const setSize = (key: 'cols' | 'rows', i: number, v: number) => updateLayout(layout.id, { [key]: layout[key].map((x, j) => (j === i ? v : x)) });

  return (
    <section className="pl-editor layout-editor">
      <div className="pl-head">
        <input className="title-input" aria-label="Layout name" placeholder="Untitled layout" value={layout.name} onChange={(e) => updateLayout(layout.id, { name: e.target.value })} />
        <div className="row-gap wrap">
          <Button icon={<IconPlay />} onClick={() => setPreviewing(true)}>Preview</Button>
          <Button
            onClick={() => {
              const copy = duplicateLayout(layout.id);
              if (copy) go(`layouts/${copy.id}`);
              toast('Layout duplicated');
            }}
          >
            Duplicate
          </Button>
        </div>
      </div>
      <p className="muted small">
        {layout.zones.length} zones · {layout.orientation} · {usedBy.length ? `Plays on ${usedBy.join(', ')}` : 'Not assigned yet. Choose it in Schedules or on a screen.'}
      </p>

      <div className="layout-workbench">
        <div className="stack-sm">
          <div className={`layout-canvas ${layout.orientation === 'portrait' ? 'is-portrait' : ''}`}>
            <Stage orientation={layout.orientation}>
              <LayoutPlayer layout={layout} playlists={state.playlists} media={state.media} selectedZone={zone?.id} onSelectZone={setZoneId} />
            </Stage>
          </div>
          <p className="muted small">Click a zone to edit it. Every zone runs on its own timer, so this preview shows the layout as it plays.</p>
        </div>

        <div className="form">
          {zone && <ZoneSettings layout={layout} zone={zone} />}

          <div className="ds-field">
            <span className="ds-field-label">Column widths</span>
            {layout.cols.map((c, i) => (
              <label key={`c${i}`} className="slider">
                <span>Column {i + 1}</span>
                <input type="range" min={0.5} max={6} step={0.25} value={c} onChange={(e) => setSize('cols', i, Number(e.target.value))} />
                <output>{share(layout.cols, i)}%</output>
              </label>
            ))}
          </div>
          <div className="ds-field">
            <span className="ds-field-label">Row heights</span>
            {layout.rows.map((r, i) => (
              <label key={`r${i}`} className="slider">
                <span>Row {i + 1}</span>
                <input type="range" min={0.25} max={6} step={0.25} value={r} onChange={(e) => setSize('rows', i, Number(e.target.value))} />
                <output>{share(layout.rows, i)}%</output>
              </label>
            ))}
          </div>
          <label className="slider">
            <span>Spacing</span>
            <input type="range" min={0} max={3} step={0.2} value={layout.gap} onChange={(e) => updateLayout(layout.id, { gap: Number(e.target.value) })} />
            <output>{layout.gap ? layout.gap.toFixed(1) : 'None'}</output>
          </label>

          <div className="danger-zone">
            {confirm ? (
              <div className="row-gap wrap">
                <span className="small">Delete this layout{usedBy.length ? ' and the schedules and overrides that use it' : ''}? This can’t be undone.</span>
                <Button
                  variant="destructive"
                  onClick={() => {
                    const name = layout.name;
                    deleteLayout(layout.id);
                    go('layouts');
                    toast(`Deleted ${name || 'layout'}`);
                  }}
                >
                  Delete
                </Button>
                <Button onClick={() => setConfirm(false)}>Cancel</Button>
              </div>
            ) : (
              <Button variant="destructive" size="sm" onClick={() => setConfirm(true)}>Delete layout</Button>
            )}
          </div>
        </div>
      </div>

      {previewing && (
        <Sheet title={`Preview · ${layout.name}`} wide onClose={() => setPreviewing(false)}>
          <div className={`layout-canvas ${layout.orientation === 'portrait' ? 'is-portrait' : ''}`}>
            <Stage orientation={layout.orientation}>
              <LayoutPlayer layout={layout} playlists={state.playlists} media={state.media} />
            </Stage>
          </div>
        </Sheet>
      )}
    </section>
  );
}

const share = (a: number[], i: number) => Math.round((a[i] / a.reduce((t, v) => t + v, 0)) * 100);

function ZoneSettings({ layout, zone }: { layout: Layout; zone: Zone }) {
  const state = useStore();
  const set = (patch: Partial<Zone>) => updateZone(layout.id, zone.id, patch);
  const aspect = zoneAspect(layout, zone);
  const warning = zoneWarning(state, layout, zone);
  return (
    <div className="zone-settings">
      <div className="zone-settings-head">
        <TextField label="Zone name" value={zone.name} onChange={(e) => set({ name: e.target.value })} />
        <span className="muted small zone-shape">
          {shapeName(aspect)} · {aspect >= 1 ? `${aspect.toFixed(1)}:1` : `1:${(1 / aspect).toFixed(1)}`}
        </span>
      </div>
      <div className="ds-field">
        <span className="ds-field-label">Shows</span>
        <SegmentedControl<ZoneKind>
          label="Zone type"
          value={zone.kind}
          onChange={(kind) => set({ kind, text: kind === 'ticker' && !zone.text ? 'Add your announcements here' : zone.text })}
          options={(['playlist', 'clock', 'ticker'] as ZoneKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
        />
      </div>
      {zone.kind === 'playlist' && (
        <>
          <Select label="Playlist" value={zone.playlistId ?? ''} onChange={(e) => set({ playlistId: e.target.value || null })}>
            <option value="">Choose a playlist</option>
            {state.playlists.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.items.length} items)
              </option>
            ))}
          </Select>
          <div className="ds-field">
            <span className="ds-field-label">Images and video</span>
            <SegmentedControl<Zone['fit']>
              label="Fit"
              value={zone.fit}
              onChange={(fit) => set({ fit })}
              options={[
                { value: 'fill', label: 'Fill (crop)' },
                { value: 'fit', label: 'Fit (show whole)' },
              ]}
            />
          </div>
          {warning && <p className="warning-note">{warning}</p>}
        </>
      )}
      {zone.kind === 'ticker' && <TextArea label="Ticker text" value={zone.text ?? ''} onChange={(text) => set({ text })} rows={3} />}
      {zone.kind === 'clock' && <p className="muted small">Shows the time and date in the screen’s own time zone.</p>}
    </div>
  );
}
