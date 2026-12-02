import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { createGroup, createSchedule, deleteGroup, deleteSchedule, updateGroup, updateSchedule } from '../lib/actions';
import { DAY_LETTERS, DAY_NAMES, formatDays, resolveForGroup, toMinutes, wallOf } from '../lib/schedule';
import type { Group, Schedule, State } from '../lib/types';
import { Button, Select, StatusPill } from '../ui/adspace';
import { IconPlus, IconTrash } from '../ui/icons';
import { ContentOptions } from '../components/ContentOptions';
import { contentById } from '../lib/layouts';
import { toast } from '../ui/toast';
import { update } from '../lib/store';

export function SchedulesPage() {
  const state = useStore();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Schedules</h1>
          <p className="page-sub">
            Each group plays its default playlist or layout unless a time slot is active. When slots overlap, the higher priority wins.
          </p>
        </div>
        <Button variant="filled" icon={<IconPlus />} onClick={() => {
            createGroup('New group');
            toast('Group added at the bottom. Rename it and set a default playlist.');
            setTimeout(() => document.querySelector('.group-card:last-child')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
          }}>New group</Button>
      </header>
      <div className="stack stagger">
        {state.groups.map((g) => (
          <GroupCard key={g.id} group={g} state={state} now={now} />
        ))}
      </div>
    </div>
  );
}

function GroupCard({ group, state, now }: { group: Group; state: State; now: Date }) {
  const schedules = state.schedules.filter((s) => s.groupId === group.id);
  const screens = state.screens.filter((s) => s.groupId === group.id);
  const res = resolveForGroup(state, group.id, now);

  return (
    <section className="ds-card group-card">
      <div className="group-head">
        <div className="min0">
          <input className="title-input small-title" aria-label="Group name" value={group.name} onChange={(e) => updateGroup(group.id, { name: e.target.value })} />
          <p className="muted small">
            {screens.length ? `${screens.length} screen${screens.length > 1 ? 's' : ''}: ${screens.map((s) => (wallOf(state, s.id) ? `${s.name} (video wall)` : s.playlistOverride ? `${s.name} (own playlist)` : s.name)).join(', ')}` : 'No screens in this group'}
          </p>
        </div>
        <div className="now-playing">
          <span className="muted small">Now playing</span>
          {res.name ? (
            <span className="np-name">
              {res.name} <span className="muted">· {res.layout ? 'layout, ' : ''}{res.source === 'schedule' ? 'time slot' : 'default'}</span>
            </span>
          ) : (
            <StatusPill status="warning">Nothing scheduled</StatusPill>
          )}
        </div>
      </div>

      <Timeline schedules={schedules} state={state} now={now} />

      <div className="slots">
        <div className="slot slot-default">
          <span className="slot-label">Default</span>
          <Select aria-label="Default playlist or layout" value={group.defaultPlaylistId ?? ''} onChange={(e) => updateGroup(group.id, { defaultPlaylistId: e.target.value || null })}>
            <option value="">Nothing</option>
            <ContentOptions state={state} />
          </Select>
          <span className="muted small slot-note">Plays whenever no time slot is active</span>
        </div>
        {schedules.map((s) => (
          <SlotRow key={s.id} s={s} state={state} />
        ))}
      </div>

      <div className="row-gap wrap">
        <Button variant="tinted" size="sm" icon={<IconPlus />} disabled={!state.playlists.length} onClick={() => {
          createSchedule(group.id, state.playlists[0].id);
          toast(`Time slot added to ${group.name}`);
        }}>
          Add time slot
        </Button>
        {screens.length === 0 && (
          <Button variant="plain" size="sm" onClick={() => {
            const snapshot = { group, schedules };
            deleteGroup(group.id);
            toast(`Deleted ${group.name}`, { label: 'Undo', run: () => update((st) => ({ ...st, groups: [...st.groups, snapshot.group], schedules: [...st.schedules, ...snapshot.schedules] })) });
          }}>Delete group</Button>
        )}
      </div>
    </section>
  );
}

function SlotRow({ s, state }: { s: Schedule; state: State }) {
  const toggleDay = (d: number) => {
    const days = s.days.includes(d) ? s.days.filter((x) => x !== d) : [...s.days, d];
    updateSchedule(s.id, { days });
  };
  return (
    <div className="slot">
      <Select className="slot-pl" aria-label="Playlist or layout" value={s.playlistId} onChange={(e) => updateSchedule(s.id, { playlistId: e.target.value })}>
        <ContentOptions state={state} />
      </Select>
      <div className="slot-when">
      <div className="days" role="group" aria-label={`Days: ${formatDays(s.days)}`}>
        {DAY_LETTERS.map((l, d) => (
          <button key={d} type="button" className="day" aria-pressed={s.days.includes(d)} aria-label={DAY_NAMES[d]} title={DAY_NAMES[d]} onClick={() => toggleDay(d)}>
            {l}
          </button>
        ))}
      </div>
      <div className="times">
        <input className="ds-input time" type="time" aria-label="Start" value={s.start} onChange={(e) => updateSchedule(s.id, { start: e.target.value })} />
        <span className="muted">to</span>
        <input className="ds-input time" type="time" aria-label="End" value={s.end} onChange={(e) => updateSchedule(s.id, { end: e.target.value })} />
      </div>
      {(s.days.length === 0 || s.start === s.end) && (
        <span className="error">{s.days.length === 0 ? 'Pick at least one day, or this slot never plays.' : 'Start and end are the same, so this slot never plays.'}</span>
      )}
      </div>
      <Select className="slot-prio" aria-label="Priority" value={s.priority} onChange={(e) => updateSchedule(s.id, { priority: Number(e.target.value) })}>
        <option value={1}>Normal</option>
        <option value={2}>High</option>
        <option value={3}>Urgent</option>
      </Select>
      <Button className="slot-del" variant="plain" size="sm" icon={<IconTrash />} aria-label="Delete time slot" onClick={() => {
        deleteSchedule(s.id);
        toast('Time slot deleted', { label: 'Undo', run: () => update((st) => ({ ...st, schedules: [...st.schedules, s] })) });
      }} />
    </div>
  );
}

/** Today, midnight to midnight, with each slot drawn to scale and a line at the current time. */
function Timeline({ schedules, state, now }: { schedules: Schedule[]; state: State; now: Date }) {
  const day = now.getDay();
  const yesterday = (day + 6) % 7;
  const pct = (m: number) => `${(m / 1440) * 100}%`;
  const blocks: { key: string; left: number; width: number; name: string; priority: number }[] = [];
  for (const s of schedules) {
    const a = toMinutes(s.start);
    const b = toMinutes(s.end);
    const name = contentById(state, s.playlistId)?.name ?? '';
    if (a <= b) {
      if (s.days.includes(day)) blocks.push({ key: s.id, left: a, width: b - a, name, priority: s.priority });
    } else {
      if (s.days.includes(day)) blocks.push({ key: s.id + 'a', left: a, width: 1440 - a, name, priority: s.priority });
      if (s.days.includes(yesterday)) blocks.push({ key: s.id + 'b', left: 0, width: b, name, priority: s.priority });
    }
  }
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return (
    <div className="timeline" aria-label={`Today, ${DAY_NAMES[day]}`}>
      <div className="tl-track">
        {blocks.map((b) => (
          <div key={b.key} className={`tl-block p${b.priority}`} style={{ left: pct(b.left), width: pct(b.width) }} title={`${b.name} · ${['', 'Normal', 'High', 'Urgent'][b.priority]} priority`}>
            <span>{b.name}</span>
          </div>
        ))}
        <div className="tl-now" style={{ left: pct(nowMin) }} />
      </div>
      <div className="tl-scale" aria-hidden="true">
        {[0, 6, 12, 18, 24].map((h) => (
          <span key={h} style={{ left: pct(h * 60) }}>{h === 24 ? '' : `${String(h).padStart(2, '0')}:00`}</span>
        ))}
      </div>
      <div className="tl-legend" aria-hidden="true">
        <span><i className="p1" />Normal</span>
        <span><i className="p2" />High</span>
        <span><i className="p3" />Urgent</span>
        <span><i className="now" />Now</span>
      </div>
    </div>
  );
}
