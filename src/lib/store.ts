import { useSyncExternalStore } from 'react';
import type { Heartbeat, State } from './types';
import { api } from './api';

/**
 * The workspace, synced with the server.
 * - Admin: edits apply locally at once and save after a short pause; a poll
 *   every few seconds brings in other changes and every screen's heartbeat.
 * - Player: one poll that sends the screen's heartbeat and receives updates
 *   and remote commands.
 */

let state: State | null = null;
let version = 0;
let editSeq = 0;
let saving: Promise<void> | null = null;
let saveTimer: number | undefined;
const heartbeats = new Map<string, Heartbeat>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Older demo versions kept everything in localStorage; clear it.
try {
  ['adspace.state.v1', 'adspace.state.v2', 'adspace.state.v3', 'adspace.state.v4', 'lumen.state.v1'].forEach((k) => localStorage.removeItem(k));
} catch {
  /* storage blocked */
}

export const getState = () => state!;
export const hasState = () => state !== null;
export const getHeartbeat = (id: string) => heartbeats.get(id) ?? null;

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
export const useStore = (): State => useSyncExternalStore(subscribe, getState);
export const subscribeStore = subscribe;

// Admin --------------------------------------------------------------------------
export function update(fn: (s: State) => Omit<State, 'version'> & { version?: number }) {
  if (!state) return;
  state = { ...fn(state), version: state.version + 1 };
  editSeq++;
  emit();
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void flush().catch(() => {}), 400);
}

/** Save pending edits now (used before actions the server must see, like pairing). */
export async function flush() {
  window.clearTimeout(saveTimer);
  if (saving) await saving.catch(() => {});
  if (!state) return;
  const snapshot = state;
  const seq = editSeq;
  saving = api<{ version: number }>('/api/state', { method: 'POST', body: JSON.stringify({ state: snapshot }) })
    .then((r) => {
      if (seq === editSeq) version = r.version;
    })
    .finally(() => {
      saving = null;
    });
  await saving;
}

type HbWire = Heartbeat & { age: number };
function applyHeartbeats(hb: Record<string, HbWire>) {
  heartbeats.clear();
  const now = Date.now();
  for (const [id, h] of Object.entries(hb)) {
    // Convert server timestamps to this browser's clock.
    const at = now - h.age;
    const shift = at - h.at;
    const instances: Record<string, number> = {};
    for (const [k, t] of Object.entries(h.instances ?? {})) instances[k] = t + shift;
    heartbeats.set(id, { ...h, at, instances });
  }
}

export async function adminSync() {
  const seq = editSeq;
  const res = await api<{ version: number; state?: State; heartbeats: Record<string, HbWire> }>(`/api/sync?v=${version}`);
  applyHeartbeats(res.heartbeats);
  // Never overwrite edits made while this request was in flight.
  if (res.state && seq === editSeq && !saving) {
    state = res.state;
    version = res.version;
  }
  emit();
}

let adminTimer: number | undefined;
export function startAdminSync() {
  window.clearInterval(adminTimer);
  const tick = () => {
    if (document.visibilityState === 'visible') adminSync().catch(() => {});
  };
  adminTimer = window.setInterval(tick, 2500);
  document.addEventListener('visibilitychange', tick);
}

export async function resetDemo() {
  window.clearTimeout(saveTimer);
  const res = await api<{ state: State; version: number }>('/api/reset', { method: 'POST' });
  state = res.state;
  version = res.version;
  editSeq++;
  emit();
}

// Player --------------------------------------------------------------------------
const CACHE = 'adspace.playerCache';
export type PlayerCommand = { type: 'identify' | 'reload' | 'fullscreen' | 'exit-fullscreen'; id: string };

/** Show the last workspace this screen received, so it can play while the network is down. */
export function loadPlayerCache() {
  try {
    const raw = localStorage.getItem(CACHE);
    if (raw && !state) {
      state = JSON.parse(raw);
      emit();
    }
  } catch {
    /* ignore */
  }
}

export async function playerSync(token: string, instance: string, hb: Omit<Heartbeat, 'at'>) {
  const res = await api<{ unpaired?: boolean; version?: number; state?: State; commands?: PlayerCommand[] }>('/api/player', {
    method: 'POST',
    admin: false,
    body: JSON.stringify({ token, v: version, hb, instance }),
  });
  if (res.unpaired) return { unpaired: true, commands: [] as PlayerCommand[] };
  if (res.state) {
    state = res.state;
    version = res.version ?? 0;
    try {
      localStorage.setItem(CACHE, JSON.stringify(res.state));
    } catch {
      /* storage full */
    }
    emit();
  }
  return { unpaired: false, commands: res.commands ?? [] };
}

/** Tell the server this player tab is closing, so the screen shows offline right away. */
export function playerGoodbye(token: string, instance: string) {
  const body = JSON.stringify({ token, instance, bye: true });
  if (!navigator.sendBeacon?.('/api/player', new Blob([body], { type: 'application/json' })))
    fetch('/api/player', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
}

export const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
