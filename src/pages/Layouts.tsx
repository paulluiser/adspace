import { useState } from 'react';
import { percentages, plural } from '../lib/format';
import { useStore } from '../lib/store';
import { createLayout, deleteLayout, duplicateLayout, updateLayout, updateZone } from '../lib/actions';
import { PRESETS, canPlace, newZone, removeTrack, shapeName, zoneAspect, zoneWarning, type Preset } from '../lib/layouts';
import { GridEditor } from '../components/GridEditor';
import type { Layout, Zone, ZoneKind } from '../lib/types';
import { Stage } from '../components/Stage';
import { LayoutPlayer } from '../components/LayoutPlayer';
import { Button, EmptyState, SegmentedControl, Select, Sheet, Switch, TextArea, TextField } from '../ui/adspace';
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
                    {plural(l.zones.length, 'zone')} · {l.orientation}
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
  // Removing the last column or row shrinks zones that cross it and removes zones that only sat in it.
  const removeLast = (axis: 'cols' | 'rows') => {
    const k = layout[axis].length - 1;
    const next = removeTrack(layout, axis, k);
    const lost = layout.zones.length - next.zones.length;
    updateLayout(layout.id, next);
    if (lost) toast(`Removed ${lost} zone${lost > 1 ? 's' : ''} that only sat in that ${axis === 'cols' ? 'column' : 'row'}`);
  };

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
        {plural(layout.zones.length, 'zone')} · {layout.orientation} · {usedBy.length ? `Plays on ${usedBy.join(', ')}` : 'Not assigned yet. Choose it in Schedules or on a screen.'}
      </p>

      <div className="layout-workbench">
        <div className="stack-sm">
          <div className={`layout-canvas ${layout.orientation === 'portrait' ? 'is-portrait' : ''}`}>
            <Stage orientation={layout.orientation}>
              <LayoutPlayer layout={layout} playlists={state.playlists} media={state.media} selectedZone={zone?.id} onSelectZone={setZoneId} />
              <GridEditor
                layout={layout}
                onResize={(axis, sizes) => updateLayout(layout.id, { [axis]: sizes })}
                onAddZone={(c, r) => {
                  const z = newZone(c, r, layout.zones.length + 1);
                  updateLayout(layout.id, { zones: [...layout.zones, z] });
                  setZoneId(z.id);
                  toast(`Added ${z.name}. Choose what it shows.`);
                }}
              />
            </Stage>
          </div>
          <p className="muted small">Click a zone to edit it. Drag the lines between zones to resize; click a dashed cell to add a zone. Every zone runs on its own timer, as it will on screen.</p>
        </div>

        <div className="form">
          {zone && <ZoneSettings layout={layout} zone={zone} />}

          <div className="zone-settings">
            <div className="panel-head">
              <span className="panel-title">Grid</span>
              <span className="muted small">
                {plural(layout.cols.length, 'column')} × {plural(layout.rows.length, 'row')}
              </span>
            </div>
            <div className="track-buttons">
              <Button size="sm" disabled={layout.cols.length >= 6} onClick={() => updateLayout(layout.id, { cols: [...layout.cols, 1] })}>Add column</Button>
              <Button size="sm" disabled={layout.cols.length <= 1} onClick={() => removeLast('cols')}>Remove column</Button>
              <Button size="sm" disabled={layout.rows.length >= 6} onClick={() => updateLayout(layout.id, { rows: [...layout.rows, 1] })}>Add row</Button>
              <Button size="sm" disabled={layout.rows.length <= 1} onClick={() => removeLast('rows')}>Remove row</Button>
            </div>
            <dl className="track-sizes">
              <div>
                <dt>Column widths</dt>
                <dd>{layout.cols.map((_, i) => `${share(layout.cols, i)}%`).join(' · ')}</dd>
              </div>
              <div>
                <dt>Row heights</dt>
                <dd>{layout.rows.map((_, i) => `${share(layout.rows, i)}%`).join(' · ')}</dd>
              </div>
            </dl>
            <label className="slider">
              <span>Spacing</span>
              <input type="range" min={0} max={3} step={0.2} value={layout.gap} onChange={(e) => updateLayout(layout.id, { gap: Number(e.target.value) })} />
              <output>{spacingName(layout.gap)}</output>
            </label>
          </div>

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

const spacingName = (g: number) => (g === 0 ? 'None' : g <= 0.8 ? 'Thin' : g <= 1.6 ? 'Medium' : 'Wide');
const share = (a: number[], i: number) => percentages(a)[i];

function ZoneSettings({ layout, zone }: { layout: Layout; zone: Zone }) {
  const state = useStore();
  const set = (patch: Partial<Zone>) => updateZone(layout.id, zone.id, patch);
  const aspect = zoneAspect(layout, zone);
  const warning = zoneWarning(state, layout, zone);
  return (
    <div className="zone-settings">
      <div className="panel-head">
        <span className="panel-title">Selected zone</span>
        <span className="muted small zone-shape">
          {shapeName(aspect)} · {aspect >= 1 ? `${aspect.toFixed(1)}:1` : `1:${(1 / aspect).toFixed(1)}`}
        </span>
      </div>
      <div className="zone-settings-head">
        <TextField label="Zone name" value={zone.name} onChange={(e) => set({ name: e.target.value })} />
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
                {p.name} ({plural(p.items.length, 'item')})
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
          <div className="switch-field">
            <Switch checked={!!zone.adaptive} onChange={(adaptive) => set({ adaptive })} label="Adapt to content" />
            <span className="ds-field-hint">
            {zone.adaptive
              ? 'Between slides, this zone grows or shrinks (up to 2×) to fit each item’s shape; neighbouring zones give way. Uses the size of each image or video.'
              : 'Off: the zone keeps its size, and items are cropped or letterboxed to fit.'}
            </span>
          </div>
          {warning && <p className="warning-note">{warning}</p>}
        </>
      )}
      {zone.kind === 'ticker' && <TextArea label="Ticker text" value={zone.text ?? ''} onChange={(text) => set({ text })} rows={3} />}
      {zone.kind === 'clock' && <p className="muted small">Shows the time and date in the screen’s own time zone.</p>}

      <div className="ds-field">
        <span className="ds-field-label">Position</span>
        <div className="zone-position">
          {(
            [
              ['Start column', 'c', layout.cols.length],
              ['Width (columns)', 'cs', layout.cols.length],
              ['Start row', 'r', layout.rows.length],
              ['Height (rows)', 'rs', layout.rows.length],
            ] as const
          ).map(([label, key, max]) => (
            <Select
              key={key}
              label={label}
              value={key === 'c' || key === 'r' ? zone[key] + 1 : zone[key]}
              onChange={(e) => {
                const v = Number(e.target.value) - (key === 'c' || key === 'r' ? 1 : 0);
                const next = { c: zone.c, r: zone.r, cs: zone.cs, rs: zone.rs, [key]: v };
                if (canPlace(layout, zone.id, next.c, next.r, next.cs, next.rs)) set({ [key]: v });
                else toast('That would overlap another zone or leave the grid. Make room first.');
              }}
            >
              {Array.from({ length: max }, (_, i) => (
                <option key={i} value={i + 1}>{i + 1}</option>
              ))}
            </Select>
          ))}
        </div>
      </div>
      <Button
        size="sm"
        variant="destructive"
        disabled={layout.zones.length <= 1}
        onClick={() => {
          updateLayout(layout.id, { zones: layout.zones.filter((z) => z.id !== zone.id) });
          toast(`Removed ${zone.name}. Its cell is empty; click it in the preview to add a zone again.`);
        }}
      >
        Remove zone
      </Button>
    </div>
  );
}
