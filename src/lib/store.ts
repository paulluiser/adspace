import { useSyncExternalStore } from 'react';
import type { Heartbeat, State } from './types';
import { api } from './api';
import { upgradeState } from './seed';
import { recordServerTime } from './clock';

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
    const lastOutage = h.lastOutage ? { ...h.lastOutage, from: h.lastOutage.from + shift, to: h.lastOutage.to + shift } : undefined;
    heartbeats.set(id, { ...h, at, instances, lastOutage });
  }
}

export async function adminSync() {
  const seq = editSeq;
  const sentAt = Date.now();
  const res = await api<{ version: number; state?: State; heartbeats: Record<string, HbWire>; now?: number }>(`/api/sync?v=${version}`);
  recordServerTime(res.now ?? 0, sentAt, Date.now());
  applyHeartbeats(res.heartbeats);
  // Never overwrite edits made while this request was in flight.
  if (res.state && seq === editSeq && !saving) {
    state = upgradeState(res.state);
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
      state = upgradeState(JSON.parse(raw));
      emit();
    }
  } catch {
    /* ignore */
  }
}

/**
 * New content waits here until its media is downloaded, so a screen never
 * switches to a playlist it can't play offline. `prepare` downloads the files
 * and reports whether everything is saved.
 */
let pending: { state: State; version: number; attempts: number } | null = null;
let preparing = false;
type Prepare = (s: State) => Promise<boolean>;
let prepare: Prepare = async () => true;
export const setPlayerPrepare = (fn: Prepare) => {
  prepare = fn;
};

function activate(next: State, nextVersion: number) {
  state = next;
  version = nextVersion;
  try {
    localStorage.setItem(CACHE, JSON.stringify(next));
  } catch {
    /* storage full */
  }
  emit();
}

async function applyPending() {
  if (!pending || preparing) return;
  preparing = true;
  const p = pending;
  try {
    // First content ever: show it now and download in the background.
    if (!state) {
      activate(p.state, p.version);
      pending = null;
      await prepare(p.state);
      return;
    }
    const ready = await prepare(p.state);
    p.attempts++;
    // Switch once everything is saved. After 3 tries, switch anyway so a deleted or broken file can't block updates.
    if (pending === p && (ready || p.attempts >= 3)) {
      activate(p.state, p.version);
      pending = null;
    }
  } finally {
    preparing = false;
  }
}

export async function playerSync(token: string, instance: string, hb: Omit<Heartbeat, 'at'>, report?: { ms: number; plays: number }) {
  const sentAt = Date.now();
  const controller = typeof AbortController === 'undefined' ? undefined : new AbortController();
  let timer: number | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => {
      reject(new Error('Player check-in timed out'));
      controller?.abort();
    }, 10_000);
  });
  const request = api<{ unpaired?: boolean; version?: number; state?: State; commands?: PlayerCommand[]; build?: string; now?: number }>('/api/player', {
    method: 'POST',
    admin: false,
    signal: controller?.signal,
    body: JSON.stringify({ token, v: pending?.version ?? version, hb, instance, report }),
  });
  const res = await Promise.race([request, deadline]).finally(() => window.clearTimeout(timer));
  recordServerTime(res.now ?? 0, sentAt, Date.now());
  if (res.unpaired) return { unpaired: true, commands: [] as PlayerCommand[], outdated: false };
  if (res.state) pending = { state: upgradeState(res.state), version: res.version ?? 0, attempts: 0 };
  void applyPending();
  // A newer version of InfoDotNet is deployed: this player reloads to pick it up.
  const outdated = !!(res.build && __BUILD__ && res.build !== __BUILD__);
  return { unpaired: false, commands: res.commands ?? [], outdated };
}

/** Re-check saved media for the content already playing (e.g. after the browser cleared some). */
export const preparePlaying = () => (state ? prepare(state) : Promise.resolve(true));

/** Tell the server this player tab is closing, so the screen shows offline right away. */
export function playerGoodbye(token: string, instance: string) {
  const body = JSON.stringify({ token, instance, bye: true });
  if (!navigator.sendBeacon?.('/api/player', new Blob([body], { type: 'application/json' })))
    fetch('/api/player', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
}

export const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
